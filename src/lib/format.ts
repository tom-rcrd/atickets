export type Ligne = { libelle: string; quantite: number | null; prix_total: number | null };
export type TvaTaux = { taux: number; base_ht: number | null; tva: number | null };
export type Decision = "en_attente" | "acceptee" | "refusee";
export type StatutNote = "brouillon" | "soumise" | "traitee" | "remboursee";

export type Ticket = {
  id: string;
  user_id: string;
  employeur_id: string;
  projet_id: string | null;
  poste_id: string | null;
  detail_id: string | null;
  note_id: string | null;
  statut: "a_verifier" | "valide";
  commercant: string | null;
  date_achat: string | null;
  total_ttc: number | null;
  total_tva: number | null;
  tva_par_taux: TvaTaux[];
  devise: string;
  moyen_paiement: string | null;
  motif: string | null;
  lignes: Ligne[];
  notes: string | null;
  remarques_lecture: string | null;
  image_path: string | null;
  decision: Decision;
  decision_motif: string | null;
  created_at: string;
};

export const CHAMPS_TICKET =
  "id, user_id, employeur_id, projet_id, poste_id, detail_id, note_id, statut, commercant, date_achat, total_ttc, total_tva, tva_par_taux, devise, moyen_paiement, motif, lignes, notes, remarques_lecture, image_path, decision, decision_motif, created_at";

export type Note = {
  id: string;
  user_id: string;
  employeur_id: string;
  titre: string;
  gestionnaire_id: string | null;
  statut: StatutNote;
  commentaire: string | null;
  commentaire_gestion: string | null;
  soumise_le: string | null;
  traitee_le: string | null;
  remboursee_le: string | null;
  montant_rembourse: number | null;
  created_at: string;
};

export const CHAMPS_NOTE =
  "id, user_id, employeur_id, titre, gestionnaire_id, statut, commentaire, commentaire_gestion, soumise_le, traitee_le, remboursee_le, montant_rembourse, created_at";

export const LIBELLE_STATUT: Record<StatutNote, string> = {
  brouillon: "Brouillon",
  soumise: "Soumise",
  traitee: "Traitée",
  remboursee: "Remboursée",
};

export const COULEUR_STATUT: Record<StatutNote, string> = {
  brouillon: "bg-surface text-encre",
  soumise: "bg-azur text-encre",
  traitee: "bg-soleil text-encre",
  remboursee: "bg-fougere text-encre",
};

export const LIBELLE_DECISION: Record<Decision, string> = {
  en_attente: "En attente",
  acceptee: "Acceptée",
  refusee: "Refusée",
};

export function montant(valeur: number | null | undefined, devise = "EUR") {
  if (valeur == null) return "—";
  return new Intl.NumberFormat("fr-BE", { style: "currency", currency: devise }).format(Number(valeur));
}

export function date(valeur: string | null | undefined) {
  if (!valeur) return "Sans date";
  const d = valeur.length === 10 ? new Date(`${valeur}T12:00:00`) : new Date(valeur);
  return new Intl.DateTimeFormat("fr-BE", { dateStyle: "medium" }).format(d);
}

/** Totaux par devise (on n'additionne jamais des devises différentes). */
export function totauxParDevise(tickets: Pick<Ticket, "total_ttc" | "total_tva" | "devise">[]) {
  const totaux = new Map<string, { ttc: number; tva: number; nombre: number }>();
  for (const t of tickets) {
    const cle = t.devise || "EUR";
    const acc = totaux.get(cle) ?? { ttc: 0, tva: 0, nombre: 0 };
    acc.ttc += Number(t.total_ttc ?? 0);
    acc.tva += Number(t.total_tva ?? 0);
    acc.nombre += 1;
    totaux.set(cle, acc);
  }
  return [...totaux.entries()].map(([devise, v]) => ({ devise, ...v }));
}

/** TVA cumulée par taux (6, 12, 21 %…), pour les tickets qui la détaillent. */
export function tvaParTaux(tickets: Pick<Ticket, "tva_par_taux">[]) {
  const parTaux = new Map<number, { base_ht: number; tva: number }>();
  for (const t of tickets) {
    for (const l of t.tva_par_taux ?? []) {
      const acc = parTaux.get(l.taux) ?? { base_ht: 0, tva: 0 };
      acc.base_ht += Number(l.base_ht ?? 0);
      acc.tva += Number(l.tva ?? 0);
      parTaux.set(l.taux, acc);
    }
  }
  return [...parTaux.entries()].sort((a, b) => a[0] - b[0]).map(([taux, v]) => ({ taux, ...v }));
}

export function echapperCsv(v: unknown) {
  let s = v == null ? "" : String(v);
  // Empêche l'interprétation comme formule dans un tableur.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}
