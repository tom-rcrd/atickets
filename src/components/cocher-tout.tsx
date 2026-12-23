"use client";

export function CocherTout() {
  return (
    <input
      type="checkbox"
      aria-label="Tout sélectionner"
      className="size-4"
      onChange={(e) => {
        const formulaire = e.currentTarget.form;
        formulaire
          ?.querySelectorAll<HTMLInputElement>("input.case-ticket")
          .forEach((c) => (c.checked = e.currentTarget.checked));
      }}
    />
  );
}
