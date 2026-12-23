import Link from "next/link";
import { date, LIBELLE_DECISION, montant, type Ticket } from "@/lib/format";
import type { Referentiel } from "@/lib/referentiel";

const COULEUR = { en_attente: "text-muet", acceptee: "text-vert-encre", refusee: "text-signal-encre" } as const;

/**
 * Tickets d'une note de frais. `actions` (espace gestion) ajoute sous chaque ticket
 * le formulaire de décision ; `photos` affiche une vignette cliquable.
 */
export function TicketsNote({
  tickets,
  referentiel: ref,
  photos,
  lienTicket,
  actions,
}: {
  tickets: Ticket[];
  referentiel: Referentiel;
  photos?: Map<string, string>;
  lienTicket?: boolean;
  actions?: (t: Ticket) => React.ReactNode;
}) {
  if (tickets.length === 0) return <p className="carte p-6 text-center text-muet">Aucun ticket dans cette note.</p>;
  return (
    <ul className="carte divide-y divide-encre/10">
      {tickets.map((t) => {
        const photo = t.image_path ? photos?.get(t.image_path) : undefined;
        return (
          <li key={t.id} className="flex flex-col gap-2 px-4 py-3">
            <div className="flex items-start gap-3">
              {photos &&
                (photo ? (
                  <a href={photo} target="_blank" rel="noreferrer" className="shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={photo} alt="Photo du ticket" className="h-20 w-16 border border-encre/12 object-cover" />
                  </a>
                ) : (
                  <div className="h-20 w-16 shrink-0 bg-surface" />
                ))}
              <div className="min-w-0 flex-1">
                <p className="font-medium">
                  {lienTicket ? (
                    <Link href={`/tickets/${t.id}`} className="hover:underline">
                      {t.commercant || "Commerçant inconnu"}
                    </Link>
                  ) : (
                    t.commercant || "Commerçant inconnu"
                  )}
                </p>
                <p className="text-sm text-muet">
                  {date(t.date_achat)} · {ref.nomProjet(t.projet_id)} · {ref.nomPoste(t.poste_id)}
                  {t.detail_id && ` › ${ref.nomDetail(t.detail_id)}`}
                </p>
                {t.motif && <p className="text-sm text-encre">Motif : {t.motif}</p>}
                <p className={`text-sm font-medium ${COULEUR[t.decision]}`}>
                  {LIBELLE_DECISION[t.decision]}
                  {t.decision_motif && <span className="font-normal"> : {t.decision_motif}</span>}
                </p>
              </div>
              <div className="shrink-0 text-right tabular-nums">
                <p className="font-medium">{montant(t.total_ttc, t.devise)}</p>
                {t.total_tva != null && <p className="text-xs text-muet">TVA {montant(t.total_tva, t.devise)}</p>}
              </div>
            </div>
            {actions?.(t)}
          </li>
        );
      })}
    </ul>
  );
}
