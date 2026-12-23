"use client";

export function BoutonImprimer() {
  return (
    <>
      <button className="bouton-secondaire" onClick={() => history.back()}>
        Retour
      </button>
      <button className="bouton" onClick={() => window.print()}>
        Imprimer / enregistrer en PDF
      </button>
    </>
  );
}
