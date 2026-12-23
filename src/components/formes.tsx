"use client";

import { useEffect } from "react";
import { shapeFor } from "@/lib/forme";

const FORMES = ".bouton, .bouton-secondaire, .bouton-danger, .ligne, .champ, .shape-hover, .action, .action-danger";

/**
 * Donne à chaque bouton, champ et ligne sa forme de survol (aBoard), tirée de son texte ou de son nom :
 * elle a l'air aléatoire mais reste la même à chaque visite. Les éléments larges s'inclinent moins.
 * Un élément qui fixe déjà --shape (navigation) garde la sienne.
 */
function poserFormes(racine: ParentNode) {
  racine.querySelectorAll<HTMLElement>(`:is(${FORMES}):not([data-forme])`).forEach((el) => {
    el.dataset.forme = "";
    if (el.style.getPropertyValue("--shape")) return;
    const texte = (el.textContent || el.getAttribute("placeholder") || "").trim().slice(0, 40);
    const cle = `${el.tagName}:${el.getAttribute("name") ?? ""}:${texte}`;
    const large = el.classList.contains("ligne") || el.classList.contains("champ") || el.offsetWidth > 320;
    const forme = shapeFor(cle, large ? 0.25 : 1, undefined, large ? 0.3 : 1) as Record<string, string>;
    el.style.setProperty("--tilt", forme["--tilt"]);
    el.style.setProperty("--shape", forme["--shape"]);
  });
}

export function Formes() {
  useEffect(() => {
    poserFormes(document);
    const obs = new MutationObserver(() => poserFormes(document));
    obs.observe(document.body, { childList: true, subtree: true });
    return () => obs.disconnect();
  }, []);
  return null;
}
