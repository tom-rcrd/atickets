import { Navigation } from "@/components/navigation";
import { exigerGestionnaire } from "@/lib/supabase/server";

export default async function LayoutGestion({ children }: LayoutProps<"/gestion">) {
  const { declarant } = await exigerGestionnaire();
  return (
    <Navigation
      titre="Gestion des notes de frais"
      liens={[{ href: "/gestion", label: "Notes reçues" }]}
      onglets={[{ href: "/gestion", label: "Notes reçues" }]}
      secondaires={declarant ? [{ href: "/", label: "Mes tickets" }] : []}
    >
      {children}
    </Navigation>
  );
}
