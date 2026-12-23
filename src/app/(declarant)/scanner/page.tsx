import type { Metadata } from "next";
import { chargerProfil } from "@/lib/employeur";
import { exigerDeclarant } from "@/lib/supabase/server";
import { Scanner } from "./scanner";

export const metadata: Metadata = { title: "Scanner" };

export default async function PageScanner() {
  const { supabase } = await exigerDeclarant();
  const { actif } = await chargerProfil(supabase);
  const { data } = await supabase
    .from("projets")
    .select("id, nom")
    .eq("employeur_id", actif.id)
    .eq("archive", false)
    .order("nom");
  return (
    <div className="page">
      <h1 className="titre-page">Scanner des tickets</h1>
      <p className="text-sm text-muet">
        Les tickets scannés sont enregistrés pour <span className="font-medium text-encre">{actif.nom}</span>.
      </p>
      <Scanner employeurId={actif.id} projets={data ?? []} />
    </div>
  );
}
