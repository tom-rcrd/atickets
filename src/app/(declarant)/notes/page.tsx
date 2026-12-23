import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { BadgeStatut } from "@/components/recap";
import { chargerProfil } from "@/lib/employeur";
import { date, montant, type StatutNote } from "@/lib/format";
import { exigerDeclarant } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Notes de frais" };

async function creerNote(formData: FormData) {
  "use server";
  const titre = String(formData.get("titre") ?? "").trim().slice(0, 120);
  if (!titre) return;
  const { supabase } = await exigerDeclarant();
  const { actif } = await chargerProfil(supabase);
  const { data: g } = await supabase
    .from("gestionnaires")
    .select("id")
    .eq("employeur_id", actif.id)
    .order("created_at")
    .limit(1);
  const { data } = await supabase
    .from("notes_frais")
    .insert({ titre, employeur_id: actif.id, gestionnaire_id: g?.[0]?.id ?? null })
    .select("id")
    .single();
  revalidatePath("/", "layout");
  if (data) redirect(`/notes/${data.id}`);
}

export default async function PageNotes() {
  const { supabase } = await exigerDeclarant();
  const { actif } = await chargerProfil(supabase);
  const [{ data: notes }, { data: tickets }] = await Promise.all([
    supabase
      .from("notes_frais")
      .select("id, titre, statut, soumise_le, remboursee_le, montant_rembourse, created_at")
      .eq("employeur_id", actif.id)
      .order("created_at", { ascending: false }),
    supabase.from("tickets").select("note_id, total_ttc, devise").eq("employeur_id", actif.id).not("note_id", "is", null),
  ]);
  const totaux = new Map<string, { n: number; eur: number }>();
  for (const t of tickets ?? []) {
    const acc = totaux.get(t.note_id!) ?? { n: 0, eur: 0 };
    acc.n++;
    if ((t.devise ?? "EUR") === "EUR") acc.eur += Number(t.total_ttc ?? 0);
    totaux.set(t.note_id!, acc);
  }
  const moisCourant = new Intl.DateTimeFormat("fr-BE", { month: "long", year: "numeric" }).format(new Date());

  return (
    <div className="page">
      <h1 className="titre-page">Notes de frais</h1>
      <form action={creerNote} className="flex gap-2">
        <input
          name="titre"
          required
          maxLength={120}
          defaultValue={`Frais ${moisCourant}`}
          className="champ"
          aria-label="Titre de la note"
        />
        <button className="bouton shrink-0">Créer</button>
      </form>
      {(notes ?? []).length === 0 ? (
        <p className="carte p-6 text-center text-muet">
          Aucune note. Crée-en une, puis ajoute-y des tickets depuis la liste des tickets.
        </p>
      ) : (
        <ul className="carte divide-y divide-encre/10">
          {(notes ?? []).map((n) => {
            const t = totaux.get(n.id) ?? { n: 0, eur: 0 };
            return (
              <li key={n.id}>
                <Link href={`/notes/${n.id}`} className="ligne flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{n.titre}</p>
                    <p className="text-sm text-muet">
                      {t.n} tickets
                      {n.soumise_le && ` · soumise le ${date(n.soumise_le)}`}
                      {n.remboursee_le && ` · remboursée le ${date(n.remboursee_le)}`}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span className="font-medium tabular-nums">{montant(t.eur)}</span>
                    <BadgeStatut statut={n.statut as StatutNote} />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
