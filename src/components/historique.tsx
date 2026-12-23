import { LIBELLE_ACTION, type Historique } from "@/lib/note";

export function JournalNote({ historique }: { historique: Historique[] }) {
  if (historique.length === 0) return null;
  return (
    <section className="carte p-4 text-sm">
      <h2 className="etiquette mb-2">Historique</h2>
      <ol className="flex flex-col gap-1">
        {historique.map((h) => (
          <li key={h.id} className="flex gap-3">
            <span className="shrink-0 text-muet tabular-nums">
              {new Date(h.created_at).toLocaleString("fr-BE", { dateStyle: "short", timeStyle: "short" })}
            </span>
            <span>
              {LIBELLE_ACTION[h.action] ?? h.action}
              {h.detail && <span className="text-muet"> : {h.detail}</span>}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
