import { Navigation } from "@/components/navigation";
import { chargerProfil } from "@/lib/employeur";
import { exigerDeclarant } from "@/lib/supabase/server";

export default async function LayoutDeclarant({ children }: LayoutProps<"/">) {
  const { supabase, gestionnaire } = await exigerDeclarant();
  const profil = await chargerProfil(supabase);
  return (
    <Navigation
      profil={profil}
      liens={[
        { href: "/", label: "Tickets" },
        { href: "/projets", label: "Projets" },
        { href: "/scanner", label: "Scanner" },
        { href: "/notes", label: "Notes" },
        { href: "/reglages", label: "Réglages" },
      ]}
      onglets={[
        { href: "/", label: "Tickets" },
        { href: "/projets", label: "Projets" },
        { href: "/notes", label: "Notes" },
      ]}
      ajout={{ href: "/scanner", label: "Ajouter un ticket" }}
      secondaires={[
        { href: "/reglages", label: "Réglages" },
        ...(gestionnaire ? [{ href: "/gestion", label: "Espace gestion" }] : []),
      ]}
    >
      {children}
    </Navigation>
  );
}
