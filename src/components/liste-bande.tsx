"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import { shapeFor } from "@/lib/forme";

export type OptionBande = { value: string; label: string; separee?: boolean };

/**
 * Liste déroulante dessinée comme la BandSelect d'aBoard : une bande grise aux coins irréguliers,
 * un chevron qui tourne à l'ouverture, puis une boîte claire où chaque choix montre sa propre bande
 * (couleur de la page) et son inclinaison quand on le pointe, à la souris ou au clavier. Le choix
 * courant porte une coche. Clavier : flèches, Début/Fin, Entrée/Espace, Échap, Tab ; saisie d'une
 * lettre pour aller au choix qui commence par elle.
 * La liste ouverte est rendue à la racine du document (portail), en position fixe sous le bouton :
 * elle passe au-dessus de tout, colonne de navigation et barre d'onglets comprises.
 */
export function ListeBande({
  options,
  valeur,
  onChoisir,
  libelle,
  desactive,
  className = "",
}: {
  options: OptionBande[];
  valeur: string;
  onChoisir: (value: string) => void;
  libelle: string;
  desactive?: boolean;
  className?: string;
}) {
  const id = useId();
  const racine = useRef<HTMLDivElement>(null);
  const bouton = useRef<HTMLButtonElement>(null);
  const liste = useRef<HTMLUListElement>(null);
  const [ouvert, setOuvert] = useState(false);
  const [pointe, setPointe] = useState(0);
  const [place, setPlace] = useState<CSSProperties | null>(null);
  const indexCourant = Math.max(
    0,
    options.findIndex((o) => o.value === valeur),
  );
  const courant = options[indexCourant];

  // Place la liste sous le bouton (ou au-dessus s'il manque de place), et la garde collée au bouton
  // quand la page défile ou change de taille. Reprend la couleur de la page, qui ne descend pas dans le portail.
  useLayoutEffect(() => {
    if (!ouvert) return;
    const placer = () => {
      const b = bouton.current;
      if (!b) return;
      const r = b.getBoundingClientRect();
      const dessous = window.innerHeight - r.bottom;
      const auDessus = dessous < 220 && r.top > dessous;
      const styleBouton = getComputedStyle(b);
      setPlace({
        position: "fixed",
        left: Math.max(8, Math.min(r.left, window.innerWidth - r.width - 8)),
        minWidth: r.width,
        maxWidth: window.innerWidth - 16,
        maxHeight: Math.max(160, (auDessus ? r.top : dessous) - 16),
        ...(auDessus
          ? { bottom: window.innerHeight - r.top + 6 }
          : { top: r.bottom + 6 }),
        ["--violet" as string]: styleBouton.getPropertyValue("--violet"),
        ["--violet-encre" as string]:
          styleBouton.getPropertyValue("--violet-encre"),
      });
    };
    placer();
    window.addEventListener("resize", placer);
    window.addEventListener("scroll", placer, true);
    return () => {
      window.removeEventListener("resize", placer);
      window.removeEventListener("scroll", placer, true);
    };
  }, [ouvert]);

  // Ferme quand on clique ailleurs (ni le bouton ni la liste).
  useEffect(() => {
    if (!ouvert) return;
    const dehors = (e: PointerEvent) => {
      const cible = e.target as Node;
      if (!racine.current?.contains(cible) && !liste.current?.contains(cible))
        setOuvert(false);
    };
    document.addEventListener("pointerdown", dehors);
    return () => document.removeEventListener("pointerdown", dehors);
  }, [ouvert]);

  // À l'ouverture, le focus passe à la liste ; le choix pointé reste visible.
  useEffect(() => {
    if (ouvert && place) liste.current?.focus({ preventScroll: true });
  }, [ouvert, place]);
  useEffect(() => {
    if (ouvert)
      document
        .getElementById(`${id}-${pointe}`)
        ?.scrollIntoView({ block: "nearest" });
  }, [ouvert, pointe, id]);

  function ouvrir(index = indexCourant) {
    if (desactive) return;
    setPointe(index);
    setOuvert(true);
  }

  function fermer(rendreFocus = true) {
    setOuvert(false);
    setPlace(null);
    if (rendreFocus) bouton.current?.focus();
  }

  function choisir(index: number) {
    const o = options[index];
    fermer();
    if (o && o.value !== valeur) onChoisir(o.value);
  }

  function toucheBouton(e: KeyboardEvent) {
    if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
      e.preventDefault();
      ouvrir(
        e.key === "ArrowUp" ? Math.max(0, indexCourant - 1) : indexCourant,
      );
    }
  }

  function toucheListe(e: KeyboardEvent) {
    const dernier = options.length - 1;
    const actions: Record<string, () => void> = {
      ArrowDown: () => setPointe((i) => Math.min(dernier, i + 1)),
      ArrowUp: () => setPointe((i) => Math.max(0, i - 1)),
      Home: () => setPointe(0),
      End: () => setPointe(dernier),
      Enter: () => choisir(pointe),
      " ": () => choisir(pointe),
      Escape: () => fermer(),
    };
    if (e.key === "Tab") return fermer(false);
    if (actions[e.key]) {
      e.preventDefault();
      return actions[e.key]();
    }
    if (e.key.length === 1) {
      const lettre = e.key.toLowerCase();
      const suivant = options.findIndex(
        (o, i) => i > pointe && o.label.toLowerCase().startsWith(lettre),
      );
      const premier = options.findIndex((o) =>
        o.label.toLowerCase().startsWith(lettre),
      );
      const cible = suivant >= 0 ? suivant : premier;
      if (cible >= 0) setPointe(cible);
    }
  }

  return (
    <div ref={racine} className={`relative ${className}`}>
      <button
        ref={bouton}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={ouvert}
        aria-controls={`${id}-liste`}
        aria-label={`${libelle} : ${courant?.label ?? ""}`}
        disabled={desactive}
        data-active={ouvert}
        onClick={() => (ouvert ? fermer() : ouvrir())}
        onKeyDown={toucheBouton}
        style={shapeFor(`${libelle}-bouton`, 0.25)}
        className="shape-hover flex h-11 w-full cursor-pointer items-center justify-between gap-2 pr-3 pl-4 text-left font-medium [--band-inset:0px] [--rest:var(--color-surface)] disabled:cursor-wait disabled:opacity-60"
      >
        <span className="min-w-0 truncate">{courant?.label}</span>
        <Chevron ouvert={ouvert} />
      </button>

      {ouvert &&
        place &&
        createPortal(
          <ul
            ref={liste}
            id={`${id}-liste`}
            role="listbox"
            tabIndex={-1}
            aria-label={libelle}
            aria-activedescendant={`${id}-${pointe}`}
            onKeyDown={toucheListe}
            style={place}
            className="liste-apparait z-[1000] overflow-y-auto bg-white p-2 outline-none"
          >
            {options.map((o, i) => (
              <li
                key={o.value}
                id={`${id}-${i}`}
                role="option"
                aria-selected={o.value === valeur}
                data-active={i === pointe}
                onPointerMove={() => setPointe(i)}
                onClick={() => choisir(i)}
                // Les choix voisins penchent en sens opposés, comme dans aBoard.
                style={shapeFor(
                  `${libelle}-${o.value}`,
                  1,
                  i % 2 ? "up" : "down",
                )}
                className={`shape-hover flex cursor-pointer items-center justify-between gap-4 px-4 py-2.5 text-sm whitespace-nowrap select-none ${
                  o.separee ? "mt-1 text-muet" : ""
                }`}
              >
                <span>{o.label}</span>
                {o.value === valeur && <Coche />}
              </li>
            ))}
          </ul>,
          document.body,
        )}
    </div>
  );
}

function Chevron({ ouvert }: { ouvert: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      className={`size-4 shrink-0 text-muet transition-transform duration-200 ${ouvert ? "rotate-180" : ""}`}
    >
      <path
        d="M4 6l4 4 4-4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
    </svg>
  );
}

function Coche() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4 shrink-0">
      <path
        d="M3.5 8.5l3 3 6-7"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
    </svg>
  );
}
