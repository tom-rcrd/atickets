import type { CSSProperties } from "react";

/** Petit générateur déterministe (mulberry32) : une même clé tire toujours les mêmes nombres. */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const hash = (text: string) => [...text].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);

/**
 * Forme de survol d'un élément (reprise d'aBoard) : une inclinaison et quatre coins rentrés.
 * Elle a l'air aléatoire mais dérive de `key`, donc chaque élément garde sa forme à chaque survol.
 * Les deux côtés penchent en sens opposés et de valeurs différentes : la forme s'élargit vers le
 * haut ou le bas, jamais un parallélogramme. Les coins restent dans 1,5 % en largeur et 7 % en hauteur.
 * `tiltScale` réduit l'inclinaison des éléments larges ; `tilt` force le sens ('up' : la droite monte).
 * Lu par les règles `.shape-hover`, `.champ`, `.bouton`… de globals.css.
 */
export function shapeFor(key: string, tiltScale = 1, tilt?: "up" | "down", across = 1): CSSProperties {
  const rand = seeded(hash(key));
  const round = (n: number) => +n.toFixed(1);
  const big = (max: number) => round(max * (0.7 + rand() * 0.3));
  const small = (max: number) => round(max * rand() * 0.2);
  const side = 1.5 * across;
  const drawn = rand() < 0.5 ? -1 : 1;
  const sign = tilt === "up" ? -1 : tilt === "down" ? 1 : drawn;
  const degrees = (sign * (0.5 + rand() * 0.5) * tiltScale).toFixed(2);

  const skip = () => rand();
  const deepOnLeft = rand() < 0.5;
  const deepAtTop = rand() < 0.5;
  let deepSide: [number, number];
  if (deepAtTop) {
    skip();
    const t = big(7);
    skip();
    deepSide = [t, small(7)];
  } else {
    skip();
    const t = small(7);
    skip();
    deepSide = [t, big(7)];
  }
  skip();
  const otherSide: [number, number] = deepAtTop ? [small(7), big(7)] : [big(7), small(7)];
  skip();
  const [leftY, rightY] = deepOnLeft ? [deepSide, otherSide] : [otherSide, deepSide];

  const widensDown = rand() < 0.5;
  const leftLeansMore = rand() < 0.5;
  const strong = round(side * (0.6 + rand() * 0.4));
  const weak = round(strong * (0.6 + rand() * 0.3));
  const [leftX, rightX] = leftLeansMore ? [strong, weak] : [weak, strong];
  const [tlX, blX, trX, brX] = widensDown ? [leftX, 0, rightX, 0] : [0, leftX, 0, rightX];

  const shape = `polygon(${tlX}% ${leftY[0]}%, ${100 - trX}% ${rightY[0]}%, ${100 - brX}% ${100 - rightY[1]}%, ${blX}% ${100 - leftY[1]}%)`;
  return { "--tilt": `${degrees}deg`, "--shape": shape } as CSSProperties;
}

/** Couleur de chaque espace, comme les pages d'aBoard. */
const COULEURS: [string, string][] = [
  ["/projets", "aqua"],
  ["/scanner", "soleil"],
  ["/notes", "orchidee"],
  ["/reglages", "citron"],
  ["/tickets", "rose"],
  ["/gestion", "azur"],
  ["/connexion", "rose"],
];

export function couleurPage(chemin: string): CSSProperties {
  const nom = COULEURS.find(([p]) => chemin.startsWith(p))?.[1] ?? "rose";
  return { "--violet": `var(--${nom})`, "--violet-encre": `var(--${nom}-encre)` } as CSSProperties;
}
