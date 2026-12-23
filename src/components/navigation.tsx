"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { changerEmployeur } from "@/app/(declarant)/profil";
import { ListeBande } from "@/components/liste-bande";
import type { Profil } from "@/lib/employeur";
import { couleurPage, shapeFor } from "@/lib/forme";

export type LienNav = { href: string; label: string; principal?: boolean };

function actif(chemin: string, href: string) {
  return href === "/" || href === "/gestion" ? chemin === href || (href === "/" && chemin.startsWith("/tickets")) : chemin.startsWith(href);
}

/** Fond de points très fins et serrés, purement décoratif (aBoard). */
export function TramePoints() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 print:hidden"
      style={{ background: "radial-gradient(circle at center, hsl(0 0% 8% / 0.15) 0.5px, transparent 0.8px) 0 0 / 14px 14px" }}
    />
  );
}

/** Rubrique où revenir après un changement de profil : la fiche ouverte appartient à l'ancien profil. */
function rubrique(chemin: string) {
  const premier = "/" + (chemin.split("/")[1] ?? "");
  return ["/projets", "/scanner", "/notes", "/reglages"].includes(premier) ? premier : "/";
}

/**
 * « pour » suivi de la liste des profils (ListeBande, au style du site). Choisir un autre employeur
 * change de profil aussitôt ; la dernière entrée mène à la gestion des employeurs.
 */
const GERER = "__gerer";

function SelecteurProfil({ profil, chemin }: { profil: Profil; chemin: string }) {
  const router = useRouter();
  const formulaire = useRef<HTMLFormElement>(null);
  const champ = useRef<HTMLInputElement>(null);
  const [envoi, setEnvoi] = useState(false);
  return (
    <form ref={formulaire} action={changerEmployeur} onSubmit={() => setEnvoi(true)} className="flex items-center gap-2">
      <input type="hidden" name="retour" value={rubrique(chemin)} />
      <input ref={champ} type="hidden" name="id" defaultValue={profil.actif.id} />
      <span className="shrink-0 pl-3 text-muet">pour</span>
      <ListeBande
        libelle="Profil employeur"
        className="min-w-0 flex-1"
        valeur={profil.actif.id}
        desactive={envoi}
        options={[
          ...profil.liste.map((e) => ({ value: e.id, label: e.nom })),
          { value: GERER, label: "Gérer les employeurs…", separee: true },
        ]}
        onChoisir={(v) => {
          if (v === GERER) return router.push("/reglages#employeurs");
          if (champ.current) champ.current.value = v;
          formulaire.current?.requestSubmit();
        }}
      />
    </form>
  );
}

/** Cadre des espaces connectés : colonne de navigation sur ordinateur, onglets en bas sur téléphone. */
export function Navigation({
  liens,
  titre,
  profil,
  extra,
  children,
}: {
  liens: LienNav[];
  titre?: string;
  profil?: Profil;
  extra?: LienNav;
  children: ReactNode;
}) {
  const chemin = usePathname();
  return (
    <div style={couleurPage(chemin)} className="flex min-h-dvh w-full bg-papier">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col bg-papier md:flex print:hidden">
        <div className="px-5 pt-5 pb-1">
          <Link href={liens[0].href} className="-mt-[0.14em] block text-3xl leading-none font-medium tracking-[-0.04em]">
            aTickets
          </Link>
          {titre && <span className="text-sm text-muet">{titre}</span>}
        </div>
        {profil && (
          <div className="px-2 pb-2">
            <SelecteurProfil key={profil.actif.id} profil={profil} chemin={chemin} />
          </div>
        )}
        <nav className="flex flex-1 flex-col gap-1 px-2 py-2">
          {liens.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              data-active={actif(chemin, l.href)}
              style={{ ...shapeFor(`nav:${l.href}`), ...couleurPage(l.href) }}
              className="shape-hover px-4 py-3 text-base"
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="flex flex-col gap-1 px-2 py-4">
          {extra && (
            <Link
              href={extra.href}
              style={{ ...shapeFor(`nav:${extra.href}`), ...couleurPage(extra.href) }}
              className="shape-hover block px-4 py-3 text-base"
            >
              {extra.label}
            </Link>
          )}
          <Link href="/compte" className="action mx-4 mt-2 self-start">
            Mon compte
          </Link>
        </div>
      </aside>

      <div className="relative flex min-w-0 flex-1 flex-col bg-surface print:bg-white">
        <TramePoints />
        {/* Chaque page est posée dans une boîte couleur papier, sur le gris pointillé. */}
        <main className="relative flex-1 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-28 md:px-10 md:pt-10 md:pb-10 print:p-0">
          <div key={chemin} className="mx-auto max-w-6xl bg-papier p-5 md:p-10 print:p-0">
            {profil && (
              <div className="-mx-2 -mt-2 mb-4 md:hidden print:hidden">
                <SelecteurProfil key={profil.actif.id} profil={profil} chemin={chemin} />
              </div>
            )}
            {children}
            <div className="mt-10 md:hidden print:hidden">
              <Link href="/compte" className="action">
                Mon compte et déconnexion
              </Link>
            </div>
          </div>
        </main>
      </div>

      <nav
        className="fixed inset-x-0 bottom-0 z-10 grid bg-papier px-1 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] md:hidden print:hidden"
        style={{ gridTemplateColumns: `repeat(${liens.length + (extra ? 1 : 0)}, minmax(0, 1fr))` }}
      >
        {[...liens, ...(extra ? [extra] : [])].map((l) => (
          <Link
            key={l.href}
            href={l.href}
            data-active={actif(chemin, l.href)}
            style={{ ...shapeFor(`onglet:${l.href}`), ...couleurPage(l.href) }}
            className={`shape-hover py-3 text-center text-xs [--band-inset:2px] ${l.principal ? "font-medium" : ""}`}
          >
            {l.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
