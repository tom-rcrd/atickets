import { chargerNote, csvNote } from "@/lib/note";
import { sessionCourante } from "@/lib/supabase/server";

export async function GET(_request: Request, { params }: RouteContext<"/export/[id]">) {
  const { id } = await params;
  const session = await sessionCourante();
  if (!session || (!session.declarant && !session.gestionnaire)) return new Response("Non autorisé", { status: 401 });
  const donnees = await chargerNote(session.supabase, id);
  if (!donnees) return new Response("Note introuvable", { status: 404 });

  const nom = donnees.note.titre.replace(/[^\p{L}\p{N} _-]/gu, "").trim() || "note-de-frais";
  return new Response(csvNote(donnees), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="note-de-frais.csv"; filename*=UTF-8''${encodeURIComponent(nom)}.csv`,
      "Cache-Control": "no-store",
    },
  });
}
