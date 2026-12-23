import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { cache } from "react";

/** Profil actif mémorisé sur l'appareil (cookie), vérifié à chaque lecture contre la liste du déclarant. */
export const COOKIE_EMPLOYEUR = "atickets_employeur";

export type Employeur = { id: string; nom: string };
export type Profil = { liste: Employeur[]; actif: Employeur };

/**
 * Employeurs du déclarant et profil actif. Au tout premier usage, un employeur « Mon employeur »
 * est créé pour ne pas bloquer la saisie ; il se renomme dans Réglages.
 */
export const chargerProfil = cache(async (supabase: SupabaseClient): Promise<Profil> => {
  const lire = () => supabase.from("employeurs").select("id, nom").order("created_at").order("nom");
  let { data, error } = await lire();
  if (error?.code === "PGRST205" || error?.code === "42P01") {
    throw new Error("Base de données pas à jour : exécute supabase/002_notes_de_frais.sql dans Supabase (SQL Editor).");
  }
  if (!data || data.length === 0) {
    await supabase.from("employeurs").insert({ nom: "Mon employeur" });
    ({ data, error } = await lire());
  }
  const liste = (data ?? []) as Employeur[];
  if (liste.length === 0) throw new Error(`Impossible de créer un employeur${error ? ` (${error.message})` : ""}`);
  const choisi = (await cookies()).get(COOKIE_EMPLOYEUR)?.value;
  return { liste, actif: liste.find((e) => e.id === choisi) ?? liste[0] };
});
