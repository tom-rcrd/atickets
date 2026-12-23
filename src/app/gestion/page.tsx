import type { Metadata } from "next";
import Link from "next/link";
import { BadgeStatut } from "@/components/recap";
import { date, montant, type StatutNote } from "@/lib/format";
import { exigerGestionnaire } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Notes reçues" };

const ORDRE: StatutNote[] = ["soumise", "traitee", "remboursee"];
const TITRE: Record<string, string> = { soumise: "À traiter", traitee: "En attente de remboursement", remboursee: "Remboursées" };

export default async function PageGestion() {
  const { supabase, user } = await exigerGestionnaire();
  // Les règles d'accès ne renvoient que les notes soumises à ce gestionnaire.
  const [{ data: notes }, { data: tickets }, { data: liens }, { data: employeurs }] = await Promise.all([
    supabase
      .from("notes_frais")
      .select("id, titre, statut, soumise_le, remboursee_le, montant_rembourse, gestionnaire_id, employeur_id")
      .neq("statut", "brouillon")
      .order("soumise_le", { ascending: false }),
    supabase.from("tickets").select("note_id, total_ttc, devise, decision").not("note_id", "is", null),
    supabase.from("gestionnaires").select("id").eq("user_id", user.id),
    supabase.from("employeurs").select("id, nom"),
  ]);
  const nomEmployeur = new Map((employeurs ?? []).map((e) => [e.id, e.nom as string]));
  const mesInvitations = new Set((liens ?? []).map((l) => l.id));
  const totaux = new Map<string, { n: number; eur: number; attente: number }>();
  for (const t of tickets ?? []) {
    const acc = totaux.get(t.note_id!) ?? { n: 0, eur: 0, attente: 0 };
    acc.n++;
    if ((t.devise ?? "EUR") === "EUR") acc.eur += Number(t.total_ttc ?? 0);
    if (t.decision === "en_attente") acc.attente++;
    totaux.set(t.note_id!, acc);
  }
  const visibles = (notes ?? []).filter((n) => n.gestionnaire_id && mesInvitations.has(n.gestionnaire_id));

  return (
    <div className="page">
      <h1 className="titre-page">Notes de frais reçues</h1>
      {visibles.length === 0 && <p className="carte p-6 text-center text-muet">Aucune note de frais pour l&apos;instant.</p>}
      {ORDRE.map((statut) => {
        const liste = visibles.filter((n) => n.statut === statut);
        if (liste.length === 0) return null;
        return (
          <section key={statut} className="flex flex-col gap-2">
            <h2 className="etiquette">
              {TITRE[statut]} ({liste.length})
            </h2>
            <ul className="carte divide-y divide-encre/10">
              {liste.map((n) => {
                const t = totaux.get(n.id) ?? { n: 0, eur: 0, attente: 0 };
                return (
                  <li key={n.id}>
                    <Link href={`/gestion/notes/${n.id}`} className="ligne flex items-center justify-between gap-3 px-4 py-3">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{n.titre}</p>
                        <p className="text-sm text-muet">
                          {nomEmployeur.has(n.employeur_id) && `pour ${nomEmployeur.get(n.employeur_id)} · `}
                          {t.n} tickets · soumise le {date(n.soumise_le)}
                          {statut === "soumise" && t.attente > 0 && <span className="text-orange-encre"> · {t.attente} à décider</span>}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span className="font-medium tabular-nums">{montant(n.montant_rembourse ?? t.eur)}</span>
                        <BadgeStatut statut={n.statut as StatutNote} />
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
