import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { TramePoints } from "@/components/navigation";
import { couleurPage } from "@/lib/forme";
import { emailAutorise, estDeclarant, lierGestionnaire, supabaseServeur } from "@/lib/supabase/server";

const MIN_MDP = 8;

async function origine() {
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
}

const lire = (f: FormData, cle: string) => String(f.get(cle) ?? "").trim();
const vers = (mode: string, cle: "erreur" | "info", valeur: string) =>
  redirect(`/connexion?${mode ? `mode=${mode}&` : ""}${cle}=${valeur}`);

async function seConnecter(f: FormData) {
  "use server";
  const email = lire(f, "email").toLowerCase();
  const password = String(f.get("password") ?? "");
  // Même réponse pour une adresse non autorisée et un mauvais mot de passe.
  if (!(await emailAutorise(email))) vers("", "erreur", "identifiants");
  const supabase = await supabaseServeur();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) vers("", "erreur", error?.code === "email_not_confirmed" ? "non-confirme" : "identifiants");
  await lierGestionnaire(data.user!);
  redirect(estDeclarant(data.user!.email) ? "/" : "/gestion");
}

async function creerCompte(f: FormData) {
  "use server";
  const email = lire(f, "email").toLowerCase();
  const password = String(f.get("password") ?? "");
  if (password.length < MIN_MDP) vers("creer", "erreur", "court");
  if (password !== String(f.get("confirmation") ?? "")) vers("creer", "erreur", "different");
  // Une adresse non autorisée reçoit la même réponse qu'une adresse autorisée.
  if (!(await emailAutorise(email))) vers("", "info", "confirmer");
  const supabase = await supabaseServeur();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: `${await origine()}/auth/callback` },
  });
  if (error) vers("creer", "erreur", error.code === "weak_password" ? "court" : "creation");
  // Compte déjà existant (créé par lien) : Supabase ne change rien ; on propose un lien pour choisir le mot de passe.
  if (data.user && (data.user.identities ?? []).length === 0) vers("lien", "info", "existe");
  // Confirmation d'adresse désactivée dans Supabase : la session est ouverte tout de suite.
  if (data.session && data.user) {
    await lierGestionnaire(data.user);
    redirect(estDeclarant(data.user.email) ? "/" : "/gestion");
  }
  vers("", "info", "confirmer");
}

async function envoyerLien(f: FormData) {
  "use server";
  const email = lire(f, "email").toLowerCase();
  // Réponse identique que l'adresse soit autorisée ou non.
  if (await emailAutorise(email)) {
    const supabase = await supabaseServeur();
    await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: `${await origine()}/auth/callback?suite=compte`, shouldCreateUser: true },
    });
  }
  vers("", "info", "envoye");
}

const ERREURS: Record<string, string> = {
  identifiants: "Adresse ou mot de passe incorrect.",
  "non-confirme": "Adresse pas encore confirmée : clique sur le lien reçu par e-mail à la création du compte.",
  "non-autorise": "Connexion impossible avec cette adresse.",
  lien: "Lien expiré ou déjà utilisé. Ouvre-le sur l'appareil où tu l'as demandé, ou demande-en un autre.",
  court: `Mot de passe trop court (${MIN_MDP} caractères minimum).`,
  different: "Les deux mots de passe ne correspondent pas.",
  creation: "Création du compte impossible pour le moment. Réessaie dans quelques minutes.",
};

const INFOS: Record<string, string> = {
  confirmer:
    "Si cette adresse est autorisée, un e-mail de confirmation vient d'être envoyé. Clique sur le lien une fois, sur cet appareil ; ensuite, tu te connectes avec ton mot de passe.",
  envoye:
    "Si cette adresse est autorisée, un lien vient d'être envoyé. Ouvre-le sur cet appareil : tu pourras ensuite choisir ton mot de passe.",
  existe: "Un compte existe déjà avec cette adresse. Reçois un lien pour te connecter et choisir ton mot de passe.",
};

type Mode = "" | "creer" | "lien";
const TITRES: Record<Mode, string> = { "": "Se connecter", creer: "Créer un compte", lien: "Recevoir un lien" };

export default async function Connexion({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string; erreur?: string; info?: string }>;
}) {
  const p = await searchParams;
  const mode: Mode = p.mode === "creer" || p.mode === "lien" ? p.mode : "";
  const erreur = p.erreur ? ERREURS[p.erreur] : undefined;
  const info = p.info ? INFOS[p.info] : undefined;

  return (
    // Cadre d'aBoard hors connexion : gris pointillé, marque géante, formulaire dans une boîte légèrement inclinée.
    <main className="relative min-h-dvh bg-surface" style={couleurPage("/connexion")}>
      <TramePoints />
      <div className="relative z-10 mx-auto grid min-h-dvh max-w-6xl content-center gap-10 px-6 py-12 md:grid-cols-[1.1fr_1fr] md:gap-16 md:px-10">
        <div>
          <h1 className="text-[22vw] leading-[0.8] font-medium tracking-[-0.06em] md:text-[8.5rem]">aTickets</h1>
          <p className="mt-4 text-2xl font-medium tracking-tight md:text-3xl">Tickets de caisse et notes de frais</p>
        </div>
        <div className="flex w-full max-w-md -rotate-[0.6deg] flex-col gap-5 self-center bg-panneau p-6 md:justify-self-end md:p-8">
          <h2 className="titre-section">{TITRES[mode]}</h2>
          {info && <p className="bande bg-violet">{info}</p>}
          {erreur && <p className="bande bg-signal">{erreur}</p>}

          {mode === "" && (
            <form action={seConnecter} className="flex flex-col gap-3">
              <Champ label="Adresse e-mail">
                <input name="email" type="email" required autoComplete="username" className="champ" />
              </Champ>
              <Champ label="Mot de passe">
                <input name="password" type="password" required autoComplete="current-password" className="champ" />
              </Champ>
              <button className="bouton">Se connecter</button>
            </form>
          )}

          {mode === "creer" && (
            <form action={creerCompte} className="flex flex-col gap-3">
              <Champ label="Adresse e-mail">
                <input name="email" type="email" required autoComplete="username" className="champ" />
              </Champ>
              <Champ label={`Mot de passe (${MIN_MDP} caractères minimum)`}>
                <input name="password" type="password" required minLength={MIN_MDP} autoComplete="new-password" className="champ" />
              </Champ>
              <Champ label="Confirmer le mot de passe">
                <input name="confirmation" type="password" required minLength={MIN_MDP} autoComplete="new-password" className="champ" />
              </Champ>
              <button className="bouton">Créer le compte</button>
              <p className="text-xs text-muet">Réservé aux adresses autorisées : toi et les gestionnaires que tu invites.</p>
            </form>
          )}

          {mode === "lien" && (
            <form action={envoyerLien} className="flex flex-col gap-3">
              <Champ label="Adresse e-mail">
                <input name="email" type="email" required autoComplete="email" className="champ" />
              </Champ>
              <button className="bouton">Recevoir un lien de connexion</button>
              <p className="text-xs text-muet">Mot de passe oublié : le lien te connecte, puis tu en choisis un nouveau.</p>
            </form>
          )}

          {/* Autres choix, bien séparés : un bouton secondaire pleine largeur, puis un petit lien. */}
          <div className="mt-2 flex flex-col gap-5 border-t border-encre/10 pt-5">
            {mode === "creer" ? (
              <Link href="/connexion" className="bouton-secondaire w-full">
                J&apos;ai déjà un compte
              </Link>
            ) : (
              <Link href="/connexion?mode=creer" className="bouton-secondaire w-full">
                Créer un compte
              </Link>
            )}
            {mode === "lien" ? (
              <Link href="/connexion" className="action self-center">
                J&apos;ai un mot de passe
              </Link>
            ) : (
              <Link href="/connexion?mode=lien" className="action self-center">
                Mot de passe oublié
              </Link>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}

function Champ({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="etiquette">{label}</span>
      {children}
    </label>
  );
}
