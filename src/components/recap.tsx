import { COULEUR_STATUT, LIBELLE_STATUT, montant, totauxParDevise, tvaParTaux, type StatutNote, type Ticket } from "@/lib/format";
import type { Referentiel } from "@/lib/referentiel";

export function BadgeStatut({ statut }: { statut: StatutNote }) {
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${COULEUR_STATUT[statut]}`}>
      {LIBELLE_STATUT[statut]}
    </span>
  );
}

export function Totaux({ tickets }: { tickets: Ticket[] }) {
  const totaux = totauxParDevise(tickets);
  if (totaux.length === 0) return null;
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {totaux.map((t) => (
        <div key={t.devise} className="carte p-4">
          <p className="etiquette">
            Total {t.devise} · {t.nombre} ticket{t.nombre > 1 ? "s" : ""}
          </p>
          <p className="mt-1 text-2xl font-medium tabular-nums">{montant(t.ttc, t.devise)}</p>
          <p className="text-sm text-muet tabular-nums">dont TVA {montant(t.tva, t.devise)}</p>
        </div>
      ))}
    </div>
  );
}

type Noeud = { cle: string; nom: string; total: number; nombre: number; enfants: Noeud[] };

function ajouter(liste: Noeud[], cle: string, nom: string, valeur: number) {
  let n = liste.find((x) => x.cle === cle);
  if (!n) {
    n = { cle, nom, total: 0, nombre: 0, enfants: [] };
    liste.push(n);
  }
  n.total += valeur;
  n.nombre += 1;
  return n;
}

/** Sous-totaux Projet > Poste > Détail (en euros ; les autres devises sont signalées à part). */
export function Ventilation({ tickets, referentiel: ref, sansProjet = false }: { tickets: Ticket[]; referentiel: Referentiel; sansProjet?: boolean }) {
  const euros = tickets.filter((t) => (t.devise || "EUR") === "EUR");
  const racine: Noeud[] = [];
  for (const t of euros) {
    const v = Number(t.total_ttc ?? 0);
    const niveau = sansProjet ? racine : ajouter(racine, t.projet_id ?? "-", ref.nomProjet(t.projet_id), v).enfants;
    const poste = ajouter(niveau, t.poste_id ?? "-", ref.nomPoste(t.poste_id), v);
    ajouter(poste.enfants, t.detail_id ?? "-", ref.nomDetail(t.detail_id), v);
  }
  const trier = (l: Noeud[]) => l.sort((a, b) => b.total - a.total);
  const tva = tvaParTaux(euros);
  const autres = tickets.length - euros.length;

  const ligne = (n: Noeud, profondeur: number) => (
    <div
      key={`${profondeur}-${n.cle}`}
      className={`flex justify-between gap-3 py-1 ${profondeur === 0 ? "font-medium" : profondeur === 1 ? "pl-4" : "pl-8 text-muet"}`}
    >
      <span>
        {n.nom} <span className="text-xs text-muet/70">({n.nombre})</span>
      </span>
      <span className="tabular-nums">{montant(n.total)}</span>
    </div>
  );

  return (
    <div className="carte p-4 text-sm">
      <h2 className="etiquette mb-2">Ventilation</h2>
      <div className="divide-y divide-encre/10">
        {trier(racine).map((n0) => (
          <div key={n0.cle} className="py-1">
            {ligne(n0, sansProjet ? 1 : 0)}
            {trier(n0.enfants).map((n1) => (
              <div key={n1.cle}>
                {ligne(n1, sansProjet ? 2 : 1)}
                {!sansProjet && trier(n1.enfants).map((n2) => ligne(n2, 2))}
              </div>
            ))}
          </div>
        ))}
      </div>
      {tva.length > 0 && (
        <div className="mt-3 border-t border-encre/12 pt-2">
          <h3 className="etiquette mb-1">TVA par taux</h3>
          {tva.map((l) => (
            <div key={l.taux} className="flex justify-between tabular-nums">
              <span>{l.taux} %</span>
              <span>
                base {montant(l.base_ht)} · TVA {montant(l.tva)}
              </span>
            </div>
          ))}
        </div>
      )}
      {autres > 0 && <p className="mt-2 text-xs text-muet">{autres} ticket(s) dans une autre devise, non inclus.</p>}
    </div>
  );
}
