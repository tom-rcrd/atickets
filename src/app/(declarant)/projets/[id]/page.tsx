import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Totaux, Ventilation } from "@/components/recap";
import { TableauTickets } from "@/components/tableau-tickets";
import { CHAMPS_TICKET, type Ticket } from "@/lib/format";
import { chargerReferentiel } from "@/lib/referentiel";
import { exigerDeclarant } from "@/lib/supabase/server";

async function modifier(id: string, formData: FormData) {
  "use server";
  const nom = String(formData.get("nom") ?? "").trim().slice(0, 120);
  const { supabase } = await exigerDeclarant();
  if (nom) await supabase.from("projets").update({ nom }).eq("id", id);
  revalidatePath("/", "layout");
}

async function archiver(id: string, archive: boolean) {
  "use server";
  const { supabase } = await exigerDeclarant();
  await supabase.from("projets").update({ archive }).eq("id", id);
  revalidatePath("/", "layout");
}

async function supprimer(id: string) {
  "use server";
  const { supabase } = await exigerDeclarant();
  // Les tickets sont conservés, « sans projet ».
  await supabase.from("projets").delete().eq("id", id);
  revalidatePath("/", "layout");
  redirect("/projets");
}

export default async function PageProjet({ params }: PageProps<"/projets/[id]">) {
  const { id } = await params;
  const { supabase, user } = await exigerDeclarant();
  const [{ data: projet }, { data }, ref] = await Promise.all([
    supabase.from("projets").select("id, nom, archive").eq("id", id).maybeSingle(),
    supabase.from("tickets").select(CHAMPS_TICKET).eq("projet_id", id).order("date_achat", { ascending: false }),
    chargerReferentiel(supabase, user.id),
  ]);
  if (!projet) notFound();
  const tickets = (data ?? []) as Ticket[];

  return (
    <div className="page">
      <form action={modifier.bind(null, id)} className="flex max-w-xl gap-2">
        <input name="nom" defaultValue={projet.nom} className="champ text-xl font-medium" aria-label="Nom du projet" />
        <button className="bouton-secondaire shrink-0 text-sm">Renommer</button>
      </form>
      <div className="grid gap-5 lg:grid-cols-[1fr_20rem]">
        <div className="flex min-w-0 flex-col gap-3">
          <TableauTickets tickets={tickets} referentiel={ref} />
          <Link href={`/?projet=${id}`} className="action">
            Gérer ces tickets (classer, ajouter à une note de frais)
          </Link>
        </div>
        <aside className="flex flex-col gap-4">
          <Totaux tickets={tickets} />
          {tickets.length > 0 && <Ventilation tickets={tickets} referentiel={ref} sansProjet />}
        </aside>
      </div>
      <div className="flex flex-wrap gap-4 text-sm">
        <form action={archiver.bind(null, id, !projet.archive)}>
          <button className="action">{projet.archive ? "Désarchiver" : "Archiver (masquer des listes)"}</button>
        </form>
        <details>
          <summary className="action-danger">Supprimer ce projet…</summary>
          <p className="mt-2 text-muet">Les tickets sont conservés, sans projet.</p>
          <form action={supprimer.bind(null, id)} className="mt-2">
            <button className="bouton-danger">Confirmer la suppression</button>
          </form>
        </details>
      </div>
    </div>
  );
}
