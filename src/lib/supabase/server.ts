import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient, type User } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

const url = () => process.env.NEXT_PUBLIC_SUPABASE_URL!;

/** Client lié à la session de l'utilisateur connecté (soumis aux règles RLS). */
export async function supabaseServeur() {
  const cookieStore = await cookies();
  return createServerClient(url(), process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (aEcrire) => {
        try {
          aEcrire.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Appelé depuis un Server Component : le proxy rafraîchit la session.
        }
      },
    },
  });
}

/**
 * Client administrateur (ignore RLS). Usages limités : vérifier qu'une adresse est invitée,
 * lier un compte gestionnaire, signer les URL des photos après contrôle d'accès.
 */
export function supabaseAdmin() {
  return createClient(url(), process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Le déclarant est défini par la configuration du serveur. */
export function estDeclarant(email: string | undefined | null) {
  const liste = (process.env.EMAILS_AUTORISES ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return !!email && liste.includes(email.toLowerCase());
}

/** Une adresse peut se connecter si elle est déclarante ou invitée comme gestionnaire. */
export async function emailAutorise(email: string | undefined | null) {
  if (!email) return false;
  if (estDeclarant(email)) return true;
  const { count } = await supabaseAdmin()
    .from("gestionnaires")
    .select("id", { count: "exact", head: true })
    .ilike("email", email.replace(/[\\%_]/g, "\\$&"));
  return (count ?? 0) > 0;
}

/** Rattache les invitations gestionnaire à ce compte (appelé à la connexion). */
export async function lierGestionnaire(user: User) {
  if (!user.email) return;
  await supabaseAdmin()
    .from("gestionnaires")
    .update({ user_id: user.id })
    .ilike("email", user.email.replace(/[\\%_]/g, "\\$&"))
    .is("user_id", null);
}

export type Session = Awaited<ReturnType<typeof sessionCourante>>;

export const sessionCourante = cache(async () => {
  const supabase = await supabaseServeur();
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user) return null;
  const declarant = estDeclarant(user.email);
  const { data: gere } = await supabase.from("gestionnaires").select("id").eq("user_id", user.id).limit(1);
  const gestionnaire = (gere ?? []).length > 0;
  return { supabase, user, declarant, gestionnaire };
});

/** Toute personne connectée et autorisée (déclarant ou gestionnaire). */
export async function exigerConnecte() {
  const s = await sessionCourante();
  if (!s) redirect("/connexion");
  if (!s.declarant && !s.gestionnaire) {
    await s.supabase.auth.signOut();
    redirect("/connexion?erreur=non-autorise");
  }
  return s;
}

/** Espace déclarant : saisie des tickets et des notes de frais. */
export async function exigerDeclarant() {
  const s = await exigerConnecte();
  if (!s.declarant) redirect("/gestion");
  return s;
}

/** Espace gestionnaire : notes de frais reçues. */
export async function exigerGestionnaire() {
  const s = await exigerConnecte();
  if (!s.gestionnaire) redirect("/");
  return s;
}
