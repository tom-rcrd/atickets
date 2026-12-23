import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { JournalNote } from "@/components/historique";
import { Message, texteErreur } from "@/components/message";
import { BadgeStatut, Totaux, Ventilation } from "@/components/recap";
import { TicketsNote } from "@/components/tickets-note";
import { date, montant, type Ticket } from "@/lib/format";
import { chargerNote, photosSignees, totalAccepte } from "@/lib/note";
import { exigerGestionnaire } from "@/lib/supabase/server";

const retour = (id: string, cle: "ok" | "erreur", texte: string) =>
  redirect(`/gestion/notes/${id}?${cle}=${encodeURIComponent(texte)}#${cle === "erreur" ? "haut" : ""}`);

async function decider(noteId: string, ticketId: string, f: FormData) {
  "use server";
  const { supabase } = await exigerGestionnaire();
  const { error } = await supabase.rpc("decider_ticket", {
    p_ticket: ticketId,
    p_decision: String(f.get("decision") ?? ""),
    p_motif: String(f.get("motif") ?? ""),
  });
  revalidatePath("/gestion", "layout");
  if (error) retour(noteId, "erreur", texteErreur(error));
  redirect(`/gestion/notes/${noteId}#t-${ticketId}`);
}

async function toutAccepter(noteId: string) {
  "use server";
  const { supabase } = await exigerGestionnaire();
  const { data } = await supabase.from("tickets").select("id").eq("note_id", noteId).eq("decision", "en_attente");
  for (const t of data ?? []) {
    const { error } = await supabase.rpc("decider_ticket", { p_ticket: t.id, p_decision: "acceptee", p_motif: "" });
    if (error) retour(noteId, "erreur", texteErreur(error));
  }
  revalidatePath("/gestion", "layout");
  retour(noteId, "ok", "Tickets restants acceptés.");
}

async function action(noteId: string, fonction: "traiter_note" | "renvoyer_note", f: FormData) {
  "use server";
  const { supabase } = await exigerGestionnaire();
  const { error } = await supabase.rpc(fonction, { p_note: noteId, p_commentaire: String(f.get("commentaire") ?? "") });
  revalidatePath("/gestion", "layout");
  if (error) retour(noteId, "erreur", texteErreur(error));
  if (fonction === "renvoyer_note") redirect("/gestion");
  retour(noteId, "ok", "Note traitée. Indique le remboursement une fois effectué.");
}

async function rembourser(noteId: string, f: FormData) {
  "use server";
  const { supabase } = await exigerGestionnaire();
  const jour = String(f.get("date") ?? "");
  const { error } = await supabase.rpc("rembourser_note", {
    p_note: noteId,
    p_montant: Number(String(f.get("montant") ?? "").replace(",", ".")),
    p_date: /^\d{4}-\d{2}-\d{2}$/.test(jour) ? jour : null,
  });
  revalidatePath("/gestion", "layout");
  if (error) retour(noteId, "erreur", texteErreur(error));
  retour(noteId, "ok", "Remboursement enregistré.");
}

export default async function PageNoteGestion({ params, searchParams }: PageProps<"/gestion/notes/[id]">) {
  const { id } = await params;
  const { ok, erreur } = (await searchParams) as { ok?: string; erreur?: string };
  const { supabase } = await exigerGestionnaire();
  const donnees = await chargerNote(supabase, id);
  if (!donnees) notFound();
  const { note, tickets, ref, historique, employeur } = donnees;
  const photos = await photosSignees(tickets);
  const aTraiter = note.statut === "soumise";
  const enAttente = tickets.filter((t) => t.decision === "en_attente").length;
  const accepte = totalAccepte(tickets);

  const formulaireDecision = (t: Ticket) =>
    aTraiter ? (
      <form id={`t-${t.id}`} action={decider.bind(null, id, t.id)} className="flex flex-wrap items-center gap-2 pl-0 sm:pl-[4.75rem]">
        <button name="decision" value="acceptee" className="bouton-secondaire min-h-9 text-sm">
          Accepter
        </button>
        <input name="motif" placeholder="Motif si refus" defaultValue={t.decision_motif ?? ""} className="champ w-auto flex-1 py-1 text-sm" />
        <button name="decision" value="refusee" className="bouton-danger min-h-9 text-sm">
          Refuser
        </button>
        {t.decision !== "en_attente" && (
          <button name="decision" value="en_attente" className="action">
            Annuler
          </button>
        )}
      </form>
    ) : null;

  return (
    <div id="haut" className="page">
      <Link href="/gestion" className="action">
        ← Notes reçues
      </Link>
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
      {note.commentaire && (
        <p className="bande bg-surface">
          <strong>Message du déclarant :</strong> {note.commentaire}
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-[1fr_22rem]">
        <div className="flex min-w-0 flex-col gap-3">
          <TicketsNote tickets={tickets} referentiel={ref} photos={photos} actions={formulaireDecision} />
          {aTraiter && enAttente > 0 && (
            <form action={toutAccepter.bind(null, id)}>
              <button className="action">Accepter les {enAttente} ticket(s) restant(s)</button>
            </form>
          )}
        </div>

        <aside className="flex flex-col gap-4">
          <Totaux tickets={tickets} />
          <div className="carte p-4 text-sm">
            <p className="flex justify-between">
              <span>Total accepté</span>
              <span className="font-medium tabular-nums">{montant(accepte)}</span>
            </p>
            {note.montant_rembourse != null && (
              <p className="flex justify-between">
                <span>Remboursé le {date(note.remboursee_le)}</span>
                <span className="font-medium tabular-nums">{montant(note.montant_rembourse)}</span>
              </p>
            )}
          </div>

          {aTraiter && (
            <form className="carte flex flex-col gap-2 p-4">
              <label className="flex flex-col gap-1">
                <span className="etiquette">Message au déclarant</span>
                <textarea name="commentaire" rows={2} className="champ" />
              </label>
              <button formAction={action.bind(null, id, "traiter_note")} className="bouton" disabled={enAttente > 0}>
                {enAttente > 0 ? `Encore ${enAttente} ticket(s) à décider` : "Valider la note"}
              </button>
              <button formAction={action.bind(null, id, "renvoyer_note")} className="bouton-secondaire">
                Renvoyer pour correction
              </button>
            </form>
          )}
          {note.statut === "traitee" && (
            <form action={rembourser.bind(null, id)} className="carte flex flex-col gap-2 p-4">
              <p className="etiquette">Remboursement effectué</p>
              <div className="flex gap-2">
                <input name="montant" inputMode="decimal" defaultValue={accepte.toFixed(2)} className="champ" aria-label="Montant" />
                <input name="date" type="date" className="champ" aria-label="Date" />
              </div>
              <button className="bouton">Marquer remboursée</button>
            </form>
          )}

          {tickets.length > 0 && <Ventilation tickets={tickets} referentiel={ref} />}
          <JournalNote historique={historique} />
        </aside>
      </div>
    </div>
  );
}
