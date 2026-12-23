import type { Referentiel } from "@/lib/referentiel";

/** Liste déroulante Poste > Détail. Valeur : "detail:<id>", "poste:<id>" ou "" (non classé). */
export function ChoixClassement({
  referentiel: ref,
  name = "classement",
  defaut,
  className = "champ",
  libelleVide = "Non classé",
}: {
  referentiel: Referentiel;
  name?: string;
  defaut?: { poste_id: string | null; detail_id: string | null };
  className?: string;
  libelleVide?: string;
}) {
  const valeur = defaut?.detail_id ? `detail:${defaut.detail_id}` : defaut?.poste_id ? `poste:${defaut.poste_id}` : "";
  return (
    <select name={name} defaultValue={valeur} className={className}>
      <option value="">{libelleVide}</option>
      {ref.postes.map((p) => (
        <optgroup key={p.id} label={p.nom}>
          <option value={`poste:${p.id}`}>{p.nom} (sans détail)</option>
          {ref.details
            .filter((d) => d.poste_id === p.id)
            .map((d) => (
              <option key={d.id} value={`detail:${d.id}`}>
                {p.nom} › {d.nom}
              </option>
            ))}
        </optgroup>
      ))}
    </select>
  );
}

/** Traduit la valeur de ChoixClassement en colonnes, en vérifiant qu'elle existe au catalogue. */
export function lireClassement(valeur: string, ref: Referentiel) {
  if (valeur.startsWith("detail:")) {
    const d = ref.details.find((x) => x.id === valeur.slice(7));
    if (d) return { poste_id: d.poste_id, detail_id: d.id };
  }
  if (valeur.startsWith("poste:")) {
    const p = ref.postes.find((x) => x.id === valeur.slice(6));
    if (p) return { poste_id: p.id, detail_id: null };
  }
  return { poste_id: null, detail_id: null };
}
