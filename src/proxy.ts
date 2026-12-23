import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PUBLIC = ["/connexion", "/auth/", "/manifest.webmanifest", "/icon", "/apple-icon"];

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (aEcrire) => {
          aEcrire.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          aEcrire.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  // Rafraîchit la session si besoin.
  const { data } = await supabase.auth.getUser();
  const chemin = request.nextUrl.pathname;
  if (!data.user && !PUBLIC.some((p) => chemin.startsWith(p))) {
    if (chemin.startsWith("/api/")) {
      return NextResponse.json({ erreur: "Non connecté" }, { status: 401 });
    }
    return NextResponse.redirect(new URL("/connexion", request.url));
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|svg|jpg|webp)$).*)"],
};
