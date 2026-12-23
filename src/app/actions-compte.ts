"use server";

import { redirect } from "next/navigation";
import { supabaseServeur } from "@/lib/supabase/server";

/** Déconnexion, depuis « Mon compte » ou le menu « ··· » de la barre d'onglets. */
export async function seDeconnecter() {
  const supabase = await supabaseServeur();
  await supabase.auth.signOut();
  redirect("/connexion");
}
