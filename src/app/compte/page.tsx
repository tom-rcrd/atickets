import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { TramePoints } from "@/components/navigation";
import { couleurPage } from "@/lib/forme";
import { exigerConnecte, supabaseServeur } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Mon compte" };

const MIN_MDP = 8;

async function changerMotDePasse(f: FormData) {
  "use server";
  const password = String(f.get("password") ?? "");
  if (password.length < MIN_MDP) redirect("/compte?erreur=court");
  if (password !== String(f.get("confirmation") ?? "")) redirect("/compte?erreur=different");
  const { supabase } = await exigerConnecte();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    redirect(
      `/compte?erreur=${
        error.code === "same_password" ? "identique" : error.code === "weak_password" ? "court" : error.code === "reauthentication_needed" ? "recent" : "inconnue"
      }`,
    );
  }
  redirect("/compte?ok=1");
}

async function seDeconnecter() {
  "use server";
  const supabase = await supabaseServeur();
  await supabase.auth.signOut();
  redirect("/connexion");
}

const ERREURS: Record<string, string> = {
  court: `Mot de passe trop court (${MIN_MDP} caractères minimum).`,
  different: "Les deux mots de passe ne correspondent pas.",
  identique: "C'est déjà ton mot de passe actuel.",
  recent: "Pour des raisons de sécurité, reconnecte-toi avec un lien (« Mot de passe oublié ») puis réessaie.",
  inconnue: "Changement impossible pour le moment.",
};

export default async function PageCompte({ searchParams }: PageProps<"/compte">) {
  const p = (await searchParams) as { ok?: string; erreur?: string; nouveau?: string };
  const { user, declarant } = await exigerConnecte();
  const accueil = declarant ? "/" : "/gestion";

  return (
    <main className="relative min-h-dvh bg-surface" style={couleurPage("/reglages")}>
      <TramePoints />
      <div className="relative z-10 mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-6 py-12">
        <Link href={accueil} className="action self-start">
          Retour à aTickets
        </Link>
        <div className="flex flex-col gap-5 bg-panneau p-6 md:p-8">
          <h1 className="titre-section">Mon compte</h1>
          <p className="text-sm">
            Connecté avec <span className="font-medium">{user.email}</span>
          </p>
          {p.nouveau && !p.ok && (
            <p className="bande bg-violet">Tu es connecté. Choisis un mot de passe pour ne plus avoir besoin de lien.</p>
          )}
          {p.ok && <p className="bande bg-violet">Mot de passe enregistré. Tu peux te connecter avec lui sur tous tes appareils.</p>}
          {p.erreur && <p className="bande bg-signal">{ERREURS[p.erreur] ?? ERREURS.inconnue}</p>}

          <form action={changerMotDePasse} className="flex flex-col gap-3">
            {/* Aide les gestionnaires de mots de passe à associer le nouveau mot de passe au bon compte. */}
            <input type="email" name="email" value={user.email ?? ""} autoComplete="username" readOnly hidden />
            <label className="flex flex-col gap-1">
              <span className="etiquette">Nouveau mot de passe ({MIN_MDP} caractères minimum)</span>
              <input name="password" type="password" required minLength={MIN_MDP} autoComplete="new-password" className="champ" />
            </label>
            <label className="flex flex-col gap-1">
              <span className="etiquette">Confirmer</span>
              <input name="confirmation" type="password" required minLength={MIN_MDP} autoComplete="new-password" className="champ" />
            </label>
            <button className="bouton">Enregistrer le mot de passe</button>
          </form>
        </div>
        <form action={seDeconnecter} className="self-start">
          <button className="action-danger">Se déconnecter</button>
        </form>
      </div>
    </main>
  );
}
