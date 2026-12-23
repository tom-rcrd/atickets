import type { Metadata } from "next";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Message, texteErreur } from "@/components/message";
import { chargerProfil } from "@/lib/employeur";
import { chargerReferentiel, initialiserCatalogue } from "@/lib/referentiel";
import { changerEmployeur } from "../profil";
import { exigerDeclarant } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Réglages" };

const nom = (f: FormData, cle = "nom") =>
  String(f.get(cle) ?? "")
    .trim()
    .slice(0, 80);
const retour = (cle: "ok" | "erreur", texte: string) =>
  redirect(`/reglages?${cle}=${encodeURIComponent(texte)}`);

async function ajouterEmployeur(f: FormData) {
  "use server";
  const { supabase } = await exigerDeclarant();
  const { error } = await supabase.from("employeurs").insert({ nom: nom(f) });
  revalidatePath("/", "layout");
  if (error)
    retour(
      "erreur",
      error.code === "23505"
        ? "Cet employeur existe déjà."
        : texteErreur(error),
    );
  retour(
    "ok",
    `${nom(f)} ajouté. Passe sur ce profil avec « pour … » en haut de la navigation.`,
  );
}

async function renommerEmployeur(id: string, f: FormData) {
  "use server";
  const { supabase } = await exigerDeclarant();
  const { error } = nom(f)
    ? await supabase
        .from("employeurs")
        .update({ nom: nom(f) })
        .eq("id", id)
    : { error: null };
  revalidatePath("/", "layout");
  if (error)
    retour(
      "erreur",
      error.code === "23505"
        ? "Cet employeur existe déjà."
        : texteErreur(error),
    );
}

async function supprimerEmployeur(id: string) {
  "use server";
  const { supabase } = await exigerDeclarant();
  const { liste } = await chargerProfil(supabase);
  if (liste.length <= 1)
    retour("erreur", "Il faut garder au moins un employeur.");
  const { error } = await supabase.from("employeurs").delete().eq("id", id);
  revalidatePath("/", "layout");
  if (error) {
    retour(
      "erreur",
      error.code === "23503"
        ? "Cet employeur a encore des tickets, des projets ou des notes de frais : déplace-les ou supprime-les d'abord."
        : texteErreur(error),
    );
  }
  retour("ok", "Employeur supprimé.");
}

async function ajouterPoste(f: FormData) {
  "use server";
  const { supabase } = await exigerDeclarant();
  const { error } = await supabase
    .from("postes")
    .insert({ nom: nom(f), ordre: 99 });
  revalidatePath("/", "layout");
  if (error)
    retour(
      "erreur",
      error.code === "23505" ? "Ce poste existe déjà." : texteErreur(error),
    );
}

async function ajouterDetail(posteId: string, f: FormData) {
  "use server";
  const { supabase } = await exigerDeclarant();
  const { error } = await supabase
    .from("details")
    .insert({ poste_id: posteId, nom: nom(f), ordre: 99 });
  revalidatePath("/", "layout");
  if (error)
    retour(
      "erreur",
      error.code === "23505" ? "Ce détail existe déjà." : texteErreur(error),
    );
}

async function renommer(table: "postes" | "details", id: string, f: FormData) {
  "use server";
  const { supabase } = await exigerDeclarant();
  if (nom(f))
    await supabase
      .from(table)
      .update({ nom: nom(f) })
      .eq("id", id);
  revalidatePath("/", "layout");
}

async function supprimer(table: "postes" | "details", id: string) {
  "use server";
  const { supabase } = await exigerDeclarant();
  // Les tickets concernés repassent « non classés » (ou sans détail).
  await supabase.from(table).delete().eq("id", id);
  revalidatePath("/", "layout");
}

async function inviter(f: FormData) {
  "use server";
  const email = String(f.get("email") ?? "")
    .trim()
    .toLowerCase();
  const { supabase } = await exigerDeclarant();
  const { actif } = await chargerProfil(supabase);
  const { error } = await supabase
    .from("gestionnaires")
    .insert({ email, nom: nom(f) || null, employeur_id: actif.id });
  revalidatePath("/reglages");
  if (error)
    retour(
      "erreur",
      error.code === "23505"
        ? "Cette adresse est déjà invitée."
        : "Adresse invalide.",
    );
  retour(
    "ok",
    `${email} peut maintenant se connecter à l'app avec son adresse.`,
  );
}

async function retirerGestionnaire(id: string) {
  "use server";
  const { supabase } = await exigerDeclarant();
  const { error } = await supabase.from("gestionnaires").delete().eq("id", id);
  revalidatePath("/reglages");
  if (error)
    retour(
      "erreur",
      "Ce gestionnaire a des notes de frais : impossible de le retirer.",
    );
}

export default async function PageReglages({
  searchParams,
}: PageProps<"/reglages">) {
  const { ok, erreur } = (await searchParams) as {
    ok?: string;
    erreur?: string;
  };
  const { supabase, user } = await exigerDeclarant();
  await initialiserCatalogue(supabase, user.id);
  const profil = await chargerProfil(supabase);
  const { actif } = profil;
  const [ref, { data: gestionnaires }] = await Promise.all([
    chargerReferentiel(supabase, user.id),
    supabase
      .from("gestionnaires")
      .select("id, email, nom, user_id")
      .eq("employeur_id", actif.id)
      .order("created_at"),
  ]);
  const h = await headers();
  const adresse = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}/connexion`;

  return (
    <div className="page">
      <h1 className="titre-page">Réglages</h1>
      <Message ok={ok} erreur={erreur} />

      <section id="employeurs" className="flex scroll-mt-6 flex-col gap-3">
        <h2 className="titre-section">Employeurs</h2>
        <p className="text-sm text-muet">
          Un profil par employeur : chacun a ses tickets, ses projets, ses notes
          de frais et ses gestionnaires. Le catalogue ci-dessous est commun.
        </p>
        <ul className="carte divide-y divide-encre/10 text-sm">
          {profil.liste.map((e) => (
            <li
              key={e.id}
              className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center"
            >
              <form
                action={renommerEmployeur.bind(null, e.id)}
                className="flex min-w-0 flex-1 gap-2"
              >
                <input
                  name="nom"
                  defaultValue={e.nom}
                  required
                  maxLength={80}
                  className="champ font-medium"
                  aria-label="Nom de l'employeur"
                />
                <button className="bouton-secondaire">OK</button>
              </form>
              <div className="flex items-center gap-4 sm:contents">
                {e.id === actif.id ? (
                  <span className="bg-violet px-3 py-1 text-xs">
                    profil actif
                  </span>
                ) : (
                  <form action={changerEmployeur}>
                    <input type="hidden" name="id" value={e.id} />
                    <input type="hidden" name="retour" value="/reglages" />
                    <button className="action">Passer sur ce profil</button>
                  </form>
                )}
                {profil.liste.length > 1 && (
                  <form action={supprimerEmployeur.bind(null, e.id)}>
                    <button className="action-danger">Supprimer</button>
                  </form>
                )}
              </div>
            </li>
          ))}
        </ul>
        <form action={ajouterEmployeur} className="flex gap-2">
          <input
            name="nom"
            required
            maxLength={80}
            placeholder="Nouvel employeur (ex. Studio Exemple)"
            className="champ"
          />
          <button className="bouton-secondaire shrink-0">Ajouter</button>
        </form>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="titre-section">Gestionnaires pour {actif.nom}</h2>
        <p className="text-sm text-muet">
          Qui reçoit les notes de frais de cet employeur. Une personne invitée
          se connecte sur <span className="font-mono">{adresse}</span> avec son
          adresse e-mail et voit uniquement les notes que tu lui soumets.
        </p>
        <ul className="carte divide-y divide-encre/10 text-sm">
          {(gestionnaires ?? []).map((g) => (
            <li
              key={g.id}
              className="flex items-center justify-between gap-3 px-4 py-3"
            >
              <span className="flex min-w-0 flex-col sm:flex-row sm:items-baseline sm:gap-2">
                <span className="truncate font-medium">{g.nom || g.email}</span>
                {g.nom && <span className="truncate text-muet">{g.email}</span>}
                <span
                  className={`text-xs ${g.user_id ? "text-vert-encre" : "text-muet/70"}`}
                >
                  {g.user_id ? "connecté" : "pas encore connecté"}
                </span>
              </span>
              <form action={retirerGestionnaire.bind(null, g.id)}>
                <button className="action-danger">Retirer</button>
              </form>
            </li>
          ))}
          {(gestionnaires ?? []).length === 0 && (
            <li className="px-4 py-3 text-muet">Aucun gestionnaire.</li>
          )}
        </ul>
        <form
          action={inviter}
          className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]"
        >
          <input
            name="email"
            type="email"
            required
            placeholder="email@employeur.be"
            aria-label="Adresse e-mail"
            className="champ"
          />
          <input
            name="nom"
            placeholder="Nom (facultatif)"
            aria-label="Nom"
            className="champ"
          />
          <button className="bouton">Inviter</button>
        </form>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="titre-section">Catalogue : postes et détails</h2>
        <p className="text-sm text-muet">
          Commun à tous les projets. La lecture automatique propose le détail le
          plus proche à chaque scan.
        </p>
        {ref.postes.map((p) => (
          <div key={p.id} className="carte p-4">
            <div className="flex items-center gap-3">
              <form
                action={renommer.bind(null, "postes", p.id)}
                className="flex min-w-0 flex-1 gap-2"
              >
                <input
                  name="nom"
                  defaultValue={p.nom}
                  className="champ font-medium"
                  aria-label="Nom du poste"
                />
                <button className="bouton-secondaire">OK</button>
              </form>
              <form action={supprimer.bind(null, "postes", p.id)}>
                <button className="action-danger">Supprimer</button>
              </form>
            </div>
            <ul className="mt-2 flex flex-wrap gap-2 pl-1 text-sm">
              {ref.details
                .filter((d) => d.poste_id === p.id)
                .map((d) => (
                  <li
                    key={d.id}
                    className="flex items-center gap-1 rounded-full bg-surface py-1 pl-3 pr-1"
                  >
                    <form action={renommer.bind(null, "details", d.id)}>
                      <input
                        name="nom"
                        defaultValue={d.nom}
                        className="w-32 bg-transparent outline-none focus:underline"
                        aria-label="Nom du détail"
                      />
                    </form>
                    <form action={supprimer.bind(null, "details", d.id)}>
                      <button
                        className="rounded-full px-1.5 text-muet hover:bg-violet"
                        aria-label={`Supprimer ${d.nom}`}
                      >
                        ×
                      </button>
                    </form>
                  </li>
                ))}
              <li>
                <form
                  action={ajouterDetail.bind(null, p.id)}
                  className="flex gap-1"
                >
                  <input
                    name="nom"
                    required
                    placeholder="+ détail"
                    className="w-28 rounded-full border border-dashed border-encre/30 px-3 py-1"
                  />
                </form>
              </li>
            </ul>
          </div>
        ))}
        <form action={ajouterPoste} className="flex gap-2">
          <input
            name="nom"
            required
            placeholder="Nouveau poste (ex. Traiteur)"
            className="champ"
          />
          <button className="bouton-secondaire shrink-0">Ajouter</button>
        </form>
      </section>
    </div>
  );
}
