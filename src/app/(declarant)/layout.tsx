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
        { href: "/scanner", label: "Scanner", principal: true },
        { href: "/notes", label: "Notes" },
        { href: "/reglages", label: "Réglages" },
      ]}
      extra={gestionnaire ? { href: "/gestion", label: "Espace gestion" } : undefined}
    >
      {children}
    </Navigation>
  );
}
