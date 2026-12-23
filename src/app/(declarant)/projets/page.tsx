import type { Metadata } from "next";
import Link from "next/link";
import { revalidatePath } from "next/cache";
import { chargerProfil } from "@/lib/employeur";
import { montant } from "@/lib/format";
import { exigerDeclarant } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Projets" };

async function creerProjet(formData: FormData) {
  "use server";
  const nom = String(formData.get("nom") ?? "").trim().slice(0, 120);
  if (!nom) return;
  const { supabase } = await exigerDeclarant();
  const { actif } = await chargerProfil(supabase);
  await supabase.from("projets").insert({ nom, employeur_id: actif.id });
  revalidatePath("/", "layout");
}

export default async function PageProjets() {
  const { supabase } = await exigerDeclarant();
  const { actif } = await chargerProfil(supabase);
  const [{ data: projets }, { data: tickets }] = await Promise.all([
    supabase.from("projets").select("id, nom, archive").eq("employeur_id", actif.id).order("archive").order("nom"),
    supabase.from("tickets").select("projet_id, total_ttc, devise").eq("employeur_id", actif.id),
  ]);
  const totaux = new Map<string, { n: number; eur: number }>();
  for (const t of tickets ?? []) {
    const cle = t.projet_id ?? "-";
    const acc = totaux.get(cle) ?? { n: 0, eur: 0 };
    acc.n++;
    if ((t.devise ?? "EUR") === "EUR") acc.eur += Number(t.total_ttc ?? 0);
    totaux.set(cle, acc);
  }
  const lignes = [
    ...(projets ?? []).map((p) => ({ ...p, href: `/projets/${p.id}` })),
    { id: "-", nom: "Sans projet", archive: false, href: "/?projet=aucun" },
  ];

  return (
    <div className="page">
      <h1 className="titre-page">Projets</h1>
      <form action={creerProjet} className="flex gap-2">
        <input name="nom" required maxLength={120} placeholder="Nom du projet" className="champ" />
        <button className="bouton shrink-0">Créer</button>
      </form>
      <ul className="carte divide-y divide-encre/10">
        {lignes.map((p) => {
          const t = totaux.get(p.id) ?? { n: 0, eur: 0 };
          return (
            <li key={p.id}>
              <Link href={p.href} className={`ligne flex items-center justify-between gap-3 px-4 py-3 ${p.archive ? "opacity-60" : ""}`}>
                <span className="font-medium">
                  {p.nom}
                  {p.archive && <span className="ml-2 text-xs font-normal text-muet">archivé</span>}
                </span>
                <span className="text-right text-sm tabular-nums">
                  <span className="font-medium">{montant(t.eur)}</span>
                  <span className="block text-xs text-muet">{t.n} tickets</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
