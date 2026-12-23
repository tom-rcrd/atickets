import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { ChoixClassement, lireClassement } from "@/components/choix-classement";
import { Message, texteErreur } from "@/components/message";
import { Totaux, Ventilation } from "@/components/recap";
import { TableauTickets } from "@/components/tableau-tickets";
import { chargerProfil } from "@/lib/employeur";
import { CHAMPS_TICKET, type Ticket } from "@/lib/format";
import { chargerReferentiel, initialiserCatalogue } from "@/lib/referentiel";
import { exigerDeclarant } from "@/lib/supabase/server";

const UUID = /^[0-9a-f-]{36}$/i;

async function actionGroupee(retour: string, formData: FormData) {
  "use server";
  const { supabase, user } = await exigerDeclarant();
  const ids = formData
    .getAll("ids")
    .map(String)
    .filter((id) => UUID.test(id));
  const action = String(formData.get("action") ?? "");
  const retourSur = (cle: "ok" | "erreur", texte: string) => {
    const u = new URL(retour, "http://x");
    u.searchParams.delete("ok");
    u.searchParams.delete("erreur");
    u.searchParams.set(cle, texte);
    return redirect(u.pathname + u.search);
  };
  if (ids.length === 0) retourSur("erreur", "Sélectionne au moins un ticket.");

  const [ref, { actif }] = await Promise.all([
    chargerReferentiel(supabase, user.id),
    chargerProfil(supabase),
  ]);
  let maj: Record<string, unknown> | null = null;
  if (action === "projet") {
    const p = String(formData.get("projet_id") ?? "");
    maj = {
      projet_id: ref.projetsDe(actif.id).some((x) => x.id === p) ? p : null,
    };
  } else if (action === "classement") {
    maj = lireClassement(String(formData.get("classement") ?? ""), ref);
  } else if (action === "note") {
    let noteId = String(formData.get("note_id") ?? "");
    if (noteId === "nouvelle") {
      const titre =
        String(formData.get("titre_note") ?? "")
          .trim()
          .slice(0, 120) || "Nouvelle note de frais";
      const { data, error } = await supabase
        .from("notes_frais")
        .insert({ titre, employeur_id: actif.id })
        .select("id")
        .single();
      if (error || !data) retourSur("erreur", texteErreur(error));
      noteId = data!.id;
    }
    if (!UUID.test(noteId)) retourSur("erreur", "Choisis une note de frais.");
    maj = { note_id: noteId };
  } else if (action === "retirer") {
    maj = { note_id: null };
  }
  if (!maj) retourSur("erreur", "Choisis une action.");

  const { error, count } = await supabase
    .from("tickets")
    .update(maj!, { count: "exact" })
    .eq("employeur_id", actif.id)
    .in("id", ids);
  revalidatePath("/", "layout");
  if (error) retourSur("erreur", texteErreur(error));
  retourSur("ok", `${count ?? ids.length} ticket(s) mis à jour.`);
}

type Filtres = {
  mois?: string;
  projet?: string;
  poste?: string;
  note?: string;
  ok?: string;
  erreur?: string;
};

export default async function PageTickets({ searchParams }: PageProps<"/">) {
  const f = (await searchParams) as Filtres;
  const { supabase, user } = await exigerDeclarant();
  await initialiserCatalogue(supabase, user.id);
  const [ref, { actif }] = await Promise.all([
    chargerReferentiel(supabase, user.id),
    chargerProfil(supabase),
  ]);
  const projets = ref.projetsDe(actif.id);

  let requete = supabase
    .from("tickets")
    .select(CHAMPS_TICKET)
    .eq("employeur_id", actif.id)
    .order("date_achat", { ascending: false, nullsFirst: true })
    .order("created_at", { ascending: false })
    .limit(1000);
  if (f.mois && /^\d{4}-\d{2}$/.test(f.mois)) {
    const [a, m] = f.mois.split("-").map(Number);
    requete = requete
      .gte("date_achat", `${f.mois}-01`)
      .lt("date_achat", new Date(Date.UTC(a, m, 1)).toISOString().slice(0, 10));
  }
  if (f.projet === "aucun") requete = requete.is("projet_id", null);
  else if (f.projet && UUID.test(f.projet))
    requete = requete.eq("projet_id", f.projet);
  if (f.poste === "aucun") requete = requete.is("poste_id", null);
  else if (f.poste && UUID.test(f.poste))
    requete = requete.eq("poste_id", f.poste);
  if (f.note === "sans") requete = requete.is("note_id", null);

  const [{ data }, { data: notesData }] = await Promise.all([
    requete,
    supabase
      .from("notes_frais")
      .select("id, titre, statut")
      .eq("employeur_id", actif.id)
      .order("created_at", { ascending: false }),
  ]);
  const tickets = (data ?? []) as Ticket[];
  const notes = (notesData ?? []) as {
    id: string;
    titre: string;
    statut: string;
  }[];
  const brouillons = notes.filter((n) => n.statut === "brouillon");
  const params = new URLSearchParams(
    Object.entries(f).filter(([k, v]) => v && k !== "ok" && k !== "erreur") as [
      string,
      string,
    ][],
  );
  const retour = `/?${params.toString()}`;
  const filtre = Object.keys(f).some(
    (k) => !["ok", "erreur"].includes(k) && f[k as keyof Filtres],
  );

  return (
    <div className="page">
      <h1 className="titre-page">Tickets</h1>
      <Message ok={f.ok} erreur={f.erreur} />

      <form className="carte grid grid-cols-2 items-end gap-3 p-4 text-sm md:flex md:flex-wrap">
        <label className="col-span-2 flex flex-col gap-1">
          <span className="etiquette">Mois</span>
          <input
            type="month"
            name="mois"
            defaultValue={f.mois}
            className="champ"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="etiquette">Projet</span>
          <select name="projet" defaultValue={f.projet ?? ""} className="champ">
            <option value="">Tous</option>
            <option value="aucun">Sans projet</option>
            {projets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nom}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="etiquette">Poste</span>
          <select name="poste" defaultValue={f.poste ?? ""} className="champ">
            <option value="">Tous</option>
            <option value="aucun">Non classé</option>
            {ref.postes.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nom}
              </option>
            ))}
          </select>
        </label>
        <label className="col-span-2 flex min-h-10 items-center gap-2">
          <input
            type="checkbox"
            name="note"
            value="sans"
            defaultChecked={f.note === "sans"}
            className="size-4"
          />
          Hors note de frais
        </label>
        <div className="col-span-2 flex items-center gap-4">
          <button className="bouton-secondaire flex-1 md:flex-none">
            Filtrer
          </button>
          {filtre && (
            <Link href="/" className="action">
              Réinitialiser
            </Link>
          )}
        </div>
      </form>

      <div className="grid gap-5 lg:grid-cols-[1fr_20rem]">
        <form
          action={actionGroupee.bind(null, retour)}
          className="flex min-w-0 flex-col gap-3"
        >
          <TableauTickets
            tickets={tickets}
            referentiel={ref}
            selection
            notes={new Map(notes.map((n) => [n.id, n.titre]))}
          />
          {tickets.length > 0 && (
            <fieldset className="carte flex flex-col gap-4 p-4 text-sm">
              <legend className="etiquette px-1">
                Pour les tickets cochés
              </legend>
              <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
                <select name="projet_id" className="champ" aria-label="Projet">
                  <option value="">Sans projet</option>
                  {projets
                    .filter((p) => !p.archive)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nom}
                      </option>
                    ))}
                </select>
                <button
                  name="action"
                  value="projet"
                  className="bouton-secondaire"
                >
                  Mettre dans ce projet
                </button>
              </div>
              <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
                <ChoixClassement referentiel={ref} className="champ" />
                <button
                  name="action"
                  value="classement"
                  className="bouton-secondaire"
                >
                  Classer
                </button>
              </div>
              <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                <select
                  name="note_id"
                  className="champ"
                  aria-label="Note de frais"
                  defaultValue={brouillons[0]?.id ?? "nouvelle"}
                >
                  {brouillons.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.titre}
                    </option>
                  ))}
                  <option value="nouvelle">Nouvelle note…</option>
                </select>
                <input
                  name="titre_note"
                  placeholder="Titre si nouvelle note"
                  className="champ"
                />
                <button
                  name="action"
                  value="note"
                  className="bouton-secondaire"
                >
                  Ajouter à la note
                </button>
              </div>
              <div>
                <button name="action" value="retirer" className="action">
                  Retirer de leur note de frais (brouillon uniquement)
                </button>
              </div>
            </fieldset>
          )}
        </form>
        <aside className="flex flex-col gap-4">
          <Totaux tickets={tickets} />
          {tickets.length > 0 && (
            <Ventilation tickets={tickets} referentiel={ref} />
          )}
        </aside>
      </div>
    </div>
  );
}
