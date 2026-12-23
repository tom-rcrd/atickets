import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { JournalNote } from "@/components/historique";
import { Message, texteErreur } from "@/components/message";
import { BadgeStatut, Totaux, Ventilation } from "@/components/recap";
import { TicketsNote } from "@/components/tickets-note";
import { date, montant } from "@/lib/format";
import { chargerNote, totalAccepte } from "@/lib/note";
import { exigerDeclarant } from "@/lib/supabase/server";

const retour = (id: string, cle: "ok" | "erreur", texte: string) =>
  redirect(`/notes/${id}?${cle}=${encodeURIComponent(texte)}`);

async function enregistrerChamps(id: string, f: FormData) {
  const { supabase } = await exigerDeclarant();
  const gestionnaire = String(f.get("gestionnaire_id") ?? "");
  const { error } = await supabase
    .from("notes_frais")
    .update({
      titre: String(f.get("titre") ?? "").trim().slice(0, 120) || "Note de frais",
      gestionnaire_id: gestionnaire || null,
      commentaire: String(f.get("commentaire") ?? "").trim().slice(0, 2000) || null,
    })
    .eq("id", id);
  return { supabase, error };
}

async function modifier(id: string, f: FormData) {
  "use server";
  const { error } = await enregistrerChamps(id, f);
  revalidatePath("/", "layout");
  if (error) retour(id, "erreur", texteErreur(error));
  retour(id, "ok", "Enregistré.");
}

/** Enregistre les champs affichés puis soumet, pour ne pas perdre un choix de gestionnaire. */
async function soumettre(id: string, f: FormData) {
  "use server";
  const { supabase, error } = await enregistrerChamps(id, f);
  if (!error) {
    const { error: e2 } = await supabase.rpc("soumettre_note", { p_note: id });
    revalidatePath("/", "layout");
    if (e2) retour(id, "erreur", texteErreur(e2));
    retour(id, "ok", "Note soumise au gestionnaire.");
  }
  retour(id, "erreur", texteErreur(error));
}

async function rappeler(id: string) {
  "use server";
  const { supabase } = await exigerDeclarant();
  const { error } = await supabase.rpc("rappeler_note", { p_note: id });
  revalidatePath("/", "layout");
  if (error) retour(id, "erreur", texteErreur(error));
  retour(id, "ok", "Note rappelée : tu peux la modifier.");
}

async function rembourser(id: string, f: FormData) {
  "use server";
  const { supabase } = await exigerDeclarant();
  const montantRembourse = Number(String(f.get("montant") ?? "").replace(",", "."));
  const jour = String(f.get("date") ?? "");
  const { error } = await supabase.rpc("rembourser_note", {
    p_note: id,
    p_montant: montantRembourse,
    p_date: /^\d{4}-\d{2}-\d{2}$/.test(jour) ? jour : null,
  });
  revalidatePath("/", "layout");
  if (error) retour(id, "erreur", texteErreur(error));
  retour(id, "ok", "Remboursement enregistré.");
}

async function supprimer(id: string) {
  "use server";
  const { supabase } = await exigerDeclarant();
  await supabase.from("notes_frais").delete().eq("id", id);
  revalidatePath("/", "layout");
  redirect("/notes");
}

export default async function PageNote({ params, searchParams }: PageProps<"/notes/[id]">) {
  const { id } = await params;
  const { ok, erreur } = (await searchParams) as { ok?: string; erreur?: string };
  const { supabase } = await exigerDeclarant();
  const donnees = await chargerNote(supabase, id);
  if (!donnees) notFound();
  const { note, tickets, ref, historique, gestionnaire, employeur } = donnees;
  const { data: gestionnaires } = await supabase
    .from("gestionnaires")
    .select("id, email, nom")
    .eq("employeur_id", note.employeur_id)
    .order("created_at");
  const brouillon = note.statut === "brouillon";
  const accepte = totalAccepte(tickets);

  return (
    <div className="page">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-3">
            <h1 className="titre-page">{note.titre}</h1>
            <BadgeStatut statut={note.statut} />
          </div>
          {employeur && <p className="text-muet">pour {employeur.nom}</p>}
        </div>
        <div className="flex gap-2 text-sm">
          <Link href={`/imprimer/${id}`} className="bouton-secondaire py-1.5">
            PDF / imprimer
          </Link>
          <a href={`/export/${id}`} className="bouton-secondaire py-1.5">
            CSV
          </a>
        </div>
      </div>
      <Message ok={ok} erreur={erreur} />
      {note.commentaire_gestion && (
        <p className="bande bg-soleil">
          <strong>Message du gestionnaire :</strong> {note.commentaire_gestion}
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-[1fr_22rem]">
        <div className="flex min-w-0 flex-col gap-3">
          <TicketsNote tickets={tickets} referentiel={ref} lienTicket />
          {brouillon && (
            <Link href="/?note=sans" className="action">
              + Ajouter des tickets (cocher dans la liste, puis « Ajouter à : {note.titre} »)
            </Link>
          )}
        </div>

        <aside className="flex flex-col gap-4">
          <Totaux tickets={tickets} />
          {note.statut !== "brouillon" && (
            <div className="carte p-4 text-sm">
              <p className="flex justify-between">
                <span>Accepté</span>
                <span className="font-medium tabular-nums">{montant(accepte)}</span>
              </p>
              {note.montant_rembourse != null && (
                <p className="flex justify-between">
                  <span>Remboursé le {date(note.remboursee_le)}</span>
                  <span className="font-medium tabular-nums">{montant(note.montant_rembourse)}</span>
                </p>
              )}
            </div>
          )}

          {brouillon ? (
            <form action={modifier.bind(null, id)} className="carte flex flex-col gap-3 p-4">
              <label className="flex flex-col gap-1">
                <span className="etiquette">Titre</span>
                <input name="titre" defaultValue={note.titre} className="champ" />
              </label>
              <label className="flex flex-col gap-1">
                <span className="etiquette">Envoyer à</span>
                <select name="gestionnaire_id" defaultValue={note.gestionnaire_id ?? ""} className="champ">
                  <option value="">— choisir —</option>
                  {(gestionnaires ?? []).map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.nom || g.email}
                    </option>
                  ))}
                </select>
                {(gestionnaires ?? []).length === 0 && (
                  <Link href="/reglages" className="action self-start text-xs">
                    Inviter un gestionnaire pour {employeur?.nom ?? "cet employeur"} dans Réglages
                  </Link>
                )}
              </label>
              <label className="flex flex-col gap-1">
                <span className="etiquette">Message (facultatif)</span>
                <textarea name="commentaire" rows={2} defaultValue={note.commentaire ?? ""} className="champ" />
              </label>
              <button className="bouton-secondaire">Enregistrer</button>
              <button formAction={soumettre.bind(null, id)} className="bouton" disabled={tickets.length === 0}>
                Soumettre au gestionnaire
              </button>
            </form>
          ) : (
            <p className="carte p-4 text-sm text-muet">
              Envoyée à <strong>{gestionnaire?.nom || gestionnaire?.email}</strong>
              {note.soumise_le && ` le ${date(note.soumise_le)}`}. La note est figée.
            </p>
          )}

          {note.statut === "soumise" && tickets.every((t) => t.decision === "en_attente") && (
            <form action={rappeler.bind(null, id)}>
              <button className="bouton-secondaire w-full">Rappeler pour modifier</button>
            </form>
          )}
          {note.statut === "traitee" && (
            <form action={rembourser.bind(null, id)} className="carte flex flex-col gap-2 p-4">
              <p className="etiquette">Remboursement reçu</p>
              <div className="flex gap-2">
                <input name="montant" inputMode="decimal" defaultValue={accepte.toFixed(2)} className="champ" aria-label="Montant" />
                <input name="date" type="date" className="champ" aria-label="Date" />
              </div>
              <button className="bouton-secondaire">Marquer remboursée</button>
            </form>
          )}

          {tickets.length > 0 && <Ventilation tickets={tickets} referentiel={ref} />}
          <JournalNote historique={historique} />

          {brouillon && (
            <details className="text-sm">
              <summary className="action-danger">Supprimer cette note…</summary>
              <p className="mt-2 text-muet">Les tickets sont conservés et redeviennent « hors note ».</p>
              <form action={supprimer.bind(null, id)} className="mt-2">
                <button className="bouton-danger">Confirmer la suppression</button>
              </form>
            </details>
          )}
        </aside>
      </div>
    </div>
  );
}
