import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { CHAMPS_NOTE, CHAMPS_TICKET, echapperCsv, type Note, type Ticket } from "./format";
import { chargerReferentiel, type Referentiel } from "./referentiel";
import { supabaseAdmin } from "./supabase/server";

export type Historique = { id: string; action: string; detail: string | null; created_at: string; acteur_id: string | null };

/**
 * Charge une note avec le client de l'utilisateur : les règles d'accès décident
 * (le déclarant voit ses notes, le gestionnaire seulement celles qui lui sont soumises).
 */
export async function chargerNote(supabase: SupabaseClient, id: string) {
  const { data: note } = await supabase.from("notes_frais").select(CHAMPS_NOTE).eq("id", id).maybeSingle();
  if (!note) return null;
  const n = note as Note;
  const [{ data: tickets }, { data: historique }, { data: gestionnaire }, { data: employeur }, ref] = await Promise.all([
    supabase.from("tickets").select(CHAMPS_TICKET).eq("note_id", id).order("date_achat", { ascending: true }),
    supabase.from("historique").select("id, action, detail, created_at, acteur_id").eq("note_id", id).order("created_at"),
    n.gestionnaire_id
      ? supabase.from("gestionnaires").select("id, email, nom").eq("id", n.gestionnaire_id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.from("employeurs").select("id, nom").eq("id", n.employeur_id).maybeSingle(),
    chargerReferentiel(supabase, n.user_id),
  ]);
  return {
    note: n,
    tickets: (tickets ?? []) as Ticket[],
    historique: (historique ?? []) as Historique[],
    gestionnaire: gestionnaire as { id: string; email: string; nom: string | null } | null,
    employeur: employeur as { id: string; nom: string } | null,
    ref,
  };
}

export type NoteChargee = NonNullable<Awaited<ReturnType<typeof chargerNote>>>;

/** URL signées des photos, pour des tickets déjà lus avec le client de l'utilisateur. */
export async function photosSignees(tickets: Ticket[], duree = 3600) {
  const chemins = tickets.map((t) => t.image_path).filter((p): p is string => !!p);
  if (chemins.length === 0) return new Map<string, string>();
  const { data } = await supabaseAdmin().storage.from("tickets").createSignedUrls(chemins, duree);
  const paires: [string, string][] = [];
  for (const s of data ?? []) if (s.path && s.signedUrl) paires.push([s.path, s.signedUrl]);
  return new Map(paires);
}

export function totalAccepte(tickets: Ticket[]) {
  return tickets
    .filter((t) => t.decision === "acceptee" && (t.devise || "EUR") === "EUR")
    .reduce((s, t) => s + Number(t.total_ttc ?? 0), 0);
}

export const LIBELLE_ACTION: Record<string, string> = {
  soumise: "Soumise",
  rappelee: "Rappelée par le déclarant",
  ticket_acceptee: "Ticket accepté",
  ticket_refusee: "Ticket refusé",
  ticket_en_attente: "Décision annulée",
  traitee: "Traitée",
  renvoyee: "Renvoyée pour correction",
  remboursee: "Remboursée",
};

export function csvNote(n: NoteChargee) {
  const { tickets, ref } = n;
  const entete = [
    "Date", "Commerçant", "Projet", "Poste", "Détail", "Motif", "Total TTC", "TVA", "Devise", "Paiement", "Décision", "Motif décision",
  ];
  const lignes = tickets.map((t) =>
    [
      t.date_achat, t.commercant, ref.nomProjet(t.projet_id), ref.nomPoste(t.poste_id), t.detail_id ? ref.nomDetail(t.detail_id) : "",
      t.motif, t.total_ttc, t.total_tva, t.devise, t.moyen_paiement, t.decision, t.decision_motif,
    ]
      .map(echapperCsv)
      .join(";"),
  );
  return "\uFEFF" + [entete.map(echapperCsv).join(";"), ...lignes].join("\r\n");
}

export type { Referentiel };
