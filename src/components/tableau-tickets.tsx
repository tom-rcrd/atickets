import Link from "next/link";
import { date, montant, type Ticket } from "@/lib/format";
import type { Referentiel } from "@/lib/referentiel";
import { CocherTout } from "./cocher-tout";

/**
 * Tableau des tickets : tableau complet sur ordinateur, cartes sur téléphone.
 * Avec `selection`, chaque ligne a une case « ids » à placer dans un <form>.
 */
export function TableauTickets({
  tickets,
  referentiel: ref,
  selection = false,
  notes,
}: {
  tickets: Ticket[];
  referentiel: Referentiel;
  selection?: boolean;
  notes?: Map<string, string>;
}) {
  if (tickets.length === 0) {
    return <p className="carte p-6 text-center text-muet">Aucun ticket.</p>;
  }
  const classement = (t: Ticket) =>
    t.detail_id ? `${ref.nomPoste(t.poste_id)} › ${ref.nomDetail(t.detail_id)}` : t.poste_id ? ref.nomPoste(t.poste_id) : null;

  return (
    <>
      {/* Ordinateur */}
      <div className="carte hidden overflow-x-auto md:block">
        <table className="w-full text-sm">
          <thead className="border-b border-encre/12 bg-surface text-left text-xs text-muet">
            <tr>
              {selection && (
                <th className="w-10 px-3 py-2">
                  <CocherTout />
                </th>
              )}
              <th className="px-3 py-2">Date</th>
              <th className="px-3 py-2">Commerçant</th>
              <th className="px-3 py-2">Projet</th>
              <th className="px-3 py-2">Poste › Détail</th>
              {notes && <th className="px-3 py-2">Note de frais</th>}
              <th className="px-3 py-2 text-right">Montant</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-encre/10">
            {tickets.map((t) => (
              <tr key={t.id} className="transition-colors hover:bg-violet">
                {selection && (
                  <td className="px-3 py-2">
                    <input type="checkbox" name="ids" value={t.id} aria-label="Sélectionner" className="case-ticket size-4" />
                  </td>
                )}
                <td className="whitespace-nowrap px-3 py-2 text-muet">{date(t.date_achat)}</td>
                <td className="px-3 py-2">
                  <Link href={`/tickets/${t.id}`} className="font-medium hover:underline">
                    {t.commercant || "Commerçant inconnu"}
                  </Link>
                  {t.statut === "a_verifier" && <span className="ml-2 text-xs text-orange-encre">à vérifier</span>}
                  {t.motif && <p className="truncate text-xs text-muet">{t.motif}</p>}
                </td>
                <td className="px-3 py-2 text-muet">{t.projet_id ? ref.nomProjet(t.projet_id) : <span className="text-muet/70">—</span>}</td>
                <td className="px-3 py-2 text-muet">{classement(t) ?? <span className="text-orange-encre">à classer</span>}</td>
                {notes && (
                  <td className="px-3 py-2 text-muet">
                    {t.note_id ? (
                      <Link href={`/notes/${t.note_id}`} className="hover:underline">
                        {notes.get(t.note_id) ?? "Note"}
                      </Link>
                    ) : (
                      <span className="text-muet/70">—</span>
                    )}
                  </td>
                )}
                <td className="whitespace-nowrap px-3 py-2 text-right font-medium tabular-nums">{montant(t.total_ttc, t.devise)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Téléphone */}
      <ul className="carte divide-y divide-encre/10 md:hidden">
        {tickets.map((t) => (
          <li key={t.id} className="flex items-center gap-3 px-3 py-3">
            {selection && <input type="checkbox" name="ids" value={t.id} aria-label="Sélectionner" className="size-5 shrink-0" />}
            <Link href={`/tickets/${t.id}`} className="flex min-w-0 flex-1 items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-medium">{t.commercant || "Commerçant inconnu"}</p>
                <p className="truncate text-sm text-muet">
                  {date(t.date_achat)} · {classement(t) ?? <span className="text-orange-encre">à classer</span>}
                </p>
                {(t.projet_id || t.statut === "a_verifier") && (
                  <p className="truncate text-xs text-muet">
                    {t.projet_id && ref.nomProjet(t.projet_id)}
                    {t.statut === "a_verifier" && <span className="ml-1 text-orange-encre">à vérifier</span>}
                  </p>
                )}
              </div>
              <p className="shrink-0 font-medium tabular-nums">{montant(t.total_ttc, t.devise)}</p>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
