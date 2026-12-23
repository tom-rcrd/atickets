import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type Poste = { id: string; nom: string; ordre: number };
export type Detail = { id: string; poste_id: string; nom: string; ordre: number };
export type Projet = { id: string; employeur_id: string; nom: string; archive: boolean };

/** Catalogue proposé au premier usage ; entièrement modifiable dans Réglages. */
const CATALOGUE_DEFAUT: Record<string, string[]> = {
  Régie: ["Main d'œuvre", "Location matériel", "Sous-traitance"],
  Transports: ["Location voiture", "Uber / taxi", "Carburant", "Parking", "Train / avion", "Péage"],
  Décoration: ["Accessoires", "Déco", "Matériaux", "Mobilier"],
  Repas: ["Restaurant", "Courses"],
  Divers: ["Fournitures", "Autre"],
};

/** Projets, postes et détails d'un déclarant (lisibles aussi par ses gestionnaires). */
export async function chargerReferentiel(supabase: SupabaseClient, declarantId: string) {
  const [{ data: projets }, { data: postes }, { data: details }] = await Promise.all([
    supabase.from("projets").select("id, employeur_id, nom, archive").eq("user_id", declarantId).order("nom"),
    supabase.from("postes").select("id, nom, ordre").eq("user_id", declarantId).order("ordre").order("nom"),
    supabase.from("details").select("id, poste_id, nom, ordre").eq("user_id", declarantId).order("ordre").order("nom"),
  ]);
  const ref = {
    projets: (projets ?? []) as Projet[],
    postes: (postes ?? []) as Poste[],
    details: (details ?? []) as Detail[],
  };
  return {
    ...ref,
    /** Projets d'un employeur (profil). */
    projetsDe: (employeurId: string) => ref.projets.filter((p) => p.employeur_id === employeurId),
    nomProjet: (id: string | null) => ref.projets.find((p) => p.id === id)?.nom ?? "Sans projet",
    nomPoste: (id: string | null) => ref.postes.find((p) => p.id === id)?.nom ?? "Non classé",
    nomDetail: (id: string | null) => ref.details.find((d) => d.id === id)?.nom ?? "—",
  };
}

export type Referentiel = Awaited<ReturnType<typeof chargerReferentiel>>;

/** Crée le catalogue par défaut si le déclarant n'a encore aucun poste. */
export async function initialiserCatalogue(supabase: SupabaseClient, declarantId: string) {
  const { count } = await supabase.from("postes").select("id", { count: "exact", head: true }).eq("user_id", declarantId);
  if ((count ?? 0) > 0) return;
  let ordre = 0;
  for (const [nom, details] of Object.entries(CATALOGUE_DEFAUT)) {
    const { data: poste } = await supabase.from("postes").insert({ nom, ordre: ordre++ }).select("id").single();
    if (!poste) continue;
    await supabase.from("details").insert(details.map((d, i) => ({ poste_id: poste.id, nom: d, ordre: i })));
  }
}
