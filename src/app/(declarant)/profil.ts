"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { chargerProfil, COOKIE_EMPLOYEUR } from "@/lib/employeur";
import { exigerDeclarant } from "@/lib/supabase/server";

const SECTIONS = ["/", "/projets", "/scanner", "/notes", "/reglages"];

/** Change de profil (employeur) et revient sur la même rubrique, avec les données de ce profil. */
export async function changerEmployeur(formData: FormData) {
  const { supabase } = await exigerDeclarant();
  const id = String(formData.get("id") ?? "");
  const retour = String(formData.get("retour") ?? "/");
  const { liste } = await chargerProfil(supabase);
  if (liste.some((e) => e.id === id)) {
    (await cookies()).set(COOKIE_EMPLOYEUR, id, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  revalidatePath("/", "layout");
  redirect(SECTIONS.includes(retour) ? retour : "/");
}
