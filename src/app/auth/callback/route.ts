import { NextResponse } from "next/server";
import { emailAutorise, estDeclarant, lierGestionnaire, supabaseServeur } from "@/lib/supabase/server";

/**
 * Retour des liens envoyés par e-mail (connexion, confirmation de compte).
 * `suite=compte` : lien « mot de passe oublié », on ouvre la page où choisir un nouveau mot de passe.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  if (code) {
    const supabase = await supabaseServeur();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error && data.user) {
      if (!(await emailAutorise(data.user.email))) {
        await supabase.auth.signOut();
        return NextResponse.redirect(new URL("/connexion?erreur=non-autorise", url.origin));
      }
      await lierGestionnaire(data.user);
      const destination =
        url.searchParams.get("suite") === "compte" ? "/compte?nouveau=1" : estDeclarant(data.user.email) ? "/" : "/gestion";
      return NextResponse.redirect(new URL(destination, url.origin));
    }
  }
  return NextResponse.redirect(new URL("/connexion?erreur=lien", url.origin));
}
