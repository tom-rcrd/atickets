"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { seDeconnecter } from "@/app/actions-compte";
import { changerEmployeur } from "@/app/(declarant)/profil";
import { ListeBande } from "@/components/liste-bande";
import type { Profil } from "@/lib/employeur";
import { couleurPage, shapeFor } from "@/lib/forme";

export type LienNav = { href: string; label: string; principal?: boolean };

function actif(chemin: string, href: string) {
  return href === "/" || href === "/gestion"
    ? chemin === href || (href === "/" && chemin.startsWith("/tickets"))
    : chemin.startsWith(href);
}

/** Fond de points très fins et serrés, purement décoratif (aBoard). */
export function TramePoints({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 print:hidden ${className}`}
      style={{
        background:
          "radial-gradient(circle at center, hsl(0 0% 8% / 0.15) 0.5px, transparent 0.8px) 0 0 / 14px 14px",
      }}
    />
  );
}

/** Rubrique où revenir après un changement de profil : la fiche ouverte appartient à l'ancien profil. */
function rubrique(chemin: string) {
  const premier = "/" + (chemin.split("/")[1] ?? "");
  return ["/projets", "/scanner", "/notes", "/reglages"].includes(premier)
    ? premier
    : "/";
}

/**
 * « pour » suivi de la liste des profils (ListeBande, au style du site). Choisir un autre employeur
 * change de profil aussitôt ; la dernière entrée mène à la gestion des employeurs.
 */
const GERER = "__gerer";

function SelecteurProfil({
  profil,
  chemin,
}: {
  profil: Profil;
  chemin: string;
}) {
  const router = useRouter();
  const formulaire = useRef<HTMLFormElement>(null);
  const champ = useRef<HTMLInputElement>(null);
  const [envoi, setEnvoi] = useState(false);
  return (
    <form
      ref={formulaire}
      action={changerEmployeur}
      onSubmit={() => setEnvoi(true)}
      className="flex items-center gap-2"
    >
      <input type="hidden" name="retour" value={rubrique(chemin)} />
      <input
        ref={champ}
        type="hidden"
        name="id"
        defaultValue={profil.actif.id}
      />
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

/** Trois points du menu « ··· ». */
function Points() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6">
      <circle cx="5" cy="12" r="1.8" fill="currentColor" />
      <circle cx="12" cy="12" r="1.8" fill="currentColor" />
      <circle cx="19" cy="12" r="1.8" fill="currentColor" />
    </svg>
  );
}

/**
 * Menu « ··· » de la barre d'onglets (téléphone) : choix de l'employeur, liens secondaires, compte et
 * déconnexion. S'ouvre au-dessus de la barre, par-dessus tout (portail), avec un voile qui le ferme.
 */
function MenuPlus({
  profil,
  liens,
  chemin,
}: {
  profil?: Profil;
  liens: LienNav[];
  chemin: string;
}) {
  const [ouvert, setOuvert] = useState(false);
  const fermer = () => setOuvert(false);

  useEffect(() => {
    if (!ouvert) return;
    const echap = (e: KeyboardEvent) => e.key === "Escape" && setOuvert(false);
    document.addEventListener("keydown", echap);
    return () => document.removeEventListener("keydown", echap);
  }, [ouvert]);

  return (
    <>
      <button
        type="button"
        aria-expanded={ouvert}
        aria-haspopup="menu"
        aria-label="Plus"
        onClick={() => setOuvert(!ouvert)}
        data-active={ouvert}
        style={shapeFor("onglet:plus")}
        className="shape-hover flex min-h-14 items-center justify-center [--band-inset:2px]"
      >
        <Points />
      </button>
      {ouvert &&
        createPortal(
          <div style={couleurPage(chemin)} className="md:hidden">
            <div
              aria-hidden="true"
              onClick={fermer}
              className="fixed inset-0 z-[999] bg-encre/25"
            />
            <div
              role="menu"
              className="liste-apparait fixed inset-x-2 z-[1000] flex max-h-[70dvh] flex-col overflow-y-auto bg-white p-2 [transform-origin:bottom_right]"
              style={{ bottom: "calc(4.5rem + env(safe-area-inset-bottom))" }}
            >
              {profil && (
                <>
                  <p className="px-4 pt-2 pb-1 text-sm text-muet">Employeur</p>
                  {profil.liste.map((e, i) => (
                    <form
                      key={e.id}
                      action={changerEmployeur}
                      onSubmit={fermer}
                    >
                      <input type="hidden" name="id" value={e.id} />
                      <input
                        type="hidden"
                        name="retour"
                        value={rubrique(chemin)}
                      />
                      <button
                        role="menuitemradio"
                        aria-checked={e.id === profil.actif.id}
                        style={shapeFor(
                          `menu:${e.id}`,
                          1,
                          i % 2 ? "up" : "down",
                        )}
                        className="shape-hover flex min-h-12 w-full items-center justify-between gap-3 px-4 text-left"
                      >
                        <span className="truncate">
                          <span className="text-muet">pour </span>
                          {e.nom}
                        </span>
                        {e.id === profil.actif.id && (
                          <svg
                            aria-hidden="true"
                            viewBox="0 0 16 16"
                            className="size-4 shrink-0"
                          >
                            <path
                              d="M3.5 8.5l3 3 6-7"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.5"
                            />
                          </svg>
                        )}
                      </button>
                    </form>
                  ))}
                  <Link
                    href="/reglages#employeurs"
                    onClick={fermer}
                    className="action mx-4 my-2 self-start"
                  >
                    Gérer les employeurs
                  </Link>
                  <div className="mx-4 my-1 border-t border-encre/10" />
                </>
              )}
              {[...liens, { href: "/compte", label: "Mon compte" }].map(
                (l, i) => (
                  <Link
                    key={l.href}
                    href={l.href}
                    role="menuitem"
                    onClick={fermer}
                    data-active={actif(chemin, l.href)}
                    style={{
                      ...shapeFor(`menu:${l.href}`, 1, i % 2 ? "down" : "up"),
                      ...couleurPage(l.href),
                    }}
                    className="shape-hover flex min-h-12 items-center px-4"
                  >
                    {l.label}
                  </Link>
                ),
              )}
              <form action={seDeconnecter} className="px-4 pt-2 pb-2">
                <button role="menuitem" className="action-danger">
                  Se déconnecter
                </button>
              </form>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

/**
 * Cadre des espaces connectés.
 * Ordinateur : colonne de navigation (liens, profil, liens secondaires) et page dans une boîte papier.
 * Téléphone : page en pleine largeur et barre d'onglets en bas, avec le « + » d'ajout au centre et le
 * menu « ··· » (employeur, liens secondaires, compte).
 */
export function Navigation({
  liens,
  onglets,
  ajout,
  secondaires = [],
  titre,
  profil,
  children,
}: {
  liens: LienNav[];
  onglets: LienNav[];
  ajout?: LienNav;
  secondaires?: LienNav[];
  titre?: string;
  profil?: Profil;
  children: ReactNode;
}) {
  const chemin = usePathname();
  // Le « + » prend la place du milieu : autant d'onglets de chaque côté (le menu compte pour un à droite).
  const moitie = Math.ceil(onglets.length / 2);
  const gauche = ajout ? onglets.slice(0, moitie) : onglets;
  const droite = ajout ? onglets.slice(moitie) : [];
  const colonnes = gauche.length + droite.length + (ajout ? 1 : 0) + 1;
  const onglet = (l: LienNav) => (
    <Link
      key={l.href}
      href={l.href}
      data-active={actif(chemin, l.href)}
      style={{ ...shapeFor(`onglet:${l.href}`), ...couleurPage(l.href) }}
      className="shape-hover flex min-h-14 items-center justify-center px-1 text-center text-xs [--band-inset:2px]"
    >
      {l.label}
    </Link>
  );

  return (
    <div
      style={couleurPage(chemin)}
      className="flex min-h-dvh w-full bg-papier"
    >
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col bg-papier md:flex print:hidden">
        <div className="px-5 pt-5 pb-1">
          <Link
            href={liens[0].href}
            className="-mt-[0.14em] block text-3xl leading-none font-medium tracking-[-0.04em]"
          >
            aTickets
          </Link>
          {titre && <span className="text-sm text-muet">{titre}</span>}
        </div>
        {profil && (
          <div className="px-2 pb-2">
            <SelecteurProfil
              key={profil.actif.id}
              profil={profil}
              chemin={chemin}
            />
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
          {secondaires
            .filter((s) => !liens.some((l) => l.href === s.href))
            .map((l) => (
              <Link
                key={l.href}
                href={l.href}
                style={{ ...shapeFor(`nav:${l.href}`), ...couleurPage(l.href) }}
                className="shape-hover block px-4 py-3 text-base"
              >
                {l.label}
              </Link>
            ))}
          <Link href="/compte" className="action mx-4 mt-2 self-start">
            Mon compte
          </Link>
        </div>
      </aside>

      <div className="relative flex min-w-0 flex-1 flex-col bg-papier md:bg-surface print:bg-white">
        <TramePoints className="hidden md:block" />
        {/* Ordinateur : la page est une boîte papier sur le gris pointillé. Téléphone : pleine largeur. */}
        <main className="relative flex-1 md:px-10 md:pt-10 md:pb-10 print:p-0">
          <div
            key={chemin}
            className="mx-auto max-w-6xl bg-papier px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[calc(6rem+env(safe-area-inset-bottom))] md:p-10 print:p-0"
          >
            {children}
          </div>
        </main>
      </div>

      <nav
        aria-label="Navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid items-center bg-papier px-1 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] shadow-[0_-1px_0_hsl(0_0%_8%/0.08)] md:hidden print:hidden"
        style={{ gridTemplateColumns: `repeat(${colonnes}, minmax(0, 1fr))` }}
      >
        {gauche.map(onglet)}
        {ajout && (
          <Link
            href={ajout.href}
            aria-label={ajout.label}
            style={shapeFor("onglet:ajout")}
            className="bouton mx-auto -mt-5 size-14 min-h-0 p-0 text-3xl leading-none font-normal"
          >
            +
          </Link>
        )}
        {droite.map(onglet)}
        <MenuPlus profil={profil} liens={secondaires} chemin={chemin} />
      </nav>
    </div>
  );
}
