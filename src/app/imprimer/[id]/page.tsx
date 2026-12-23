import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { BoutonImprimer } from "./bouton-imprimer";
import { Ventilation } from "@/components/recap";
import { date, LIBELLE_DECISION, LIBELLE_STATUT, montant, totauxParDevise } from "@/lib/format";
import { chargerNote, photosSignees, totalAccepte } from "@/lib/note";
import { sessionCourante } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Note de frais" };

/** Version imprimable (et « Enregistrer en PDF ») d'une note, pour le déclarant comme pour le gestionnaire. */
export default async function PageImprimer({ params }: PageProps<"/imprimer/[id]">) {
  const { id } = await params;
  const session = await sessionCourante();
  if (!session || (!session.declarant && !session.gestionnaire)) redirect("/connexion");
  const donnees = await chargerNote(session.supabase, id);
  if (!donnees) notFound();
  const { note, tickets, ref, gestionnaire, employeur } = donnees;
  const photos = await photosSignees(tickets);
  const totaux = totauxParDevise(tickets);
  const decide = note.statut === "traitee" || note.statut === "remboursee";

  return (
    <main className="mx-auto max-w-4xl bg-panneau p-6 text-sm print:max-w-none print:p-0">
      <div className="mb-4 flex justify-end gap-2 print:hidden">
        <BoutonImprimer />
      </div>

      <header className="mb-4 flex items-start justify-between gap-4 border-b border-encre/12 pb-3">
        <div>
          <p className="etiquette">Note de frais{employeur && ` pour ${employeur.nom}`}</p>
          <h1 className="text-3xl font-medium tracking-tight">{note.titre}</h1>
          <p className="text-muet">
            Statut : {LIBELLE_STATUT[note.statut]}
            {note.soumise_le && ` · soumise le ${date(note.soumise_le)}`}
            {gestionnaire && ` · à ${gestionnaire.nom || gestionnaire.email}`}
          </p>
        </div>
        <div className="text-right">
          {totaux.map((t) => (
            <p key={t.devise} className="text-xl font-medium tabular-nums">
              {montant(t.ttc, t.devise)}
            </p>
          ))}
          <p className="text-muet">{tickets.length} justificatif(s)</p>
          {decide && <p className="tabular-nums">Accepté : {montant(totalAccepte(tickets))}</p>}
          {note.montant_rembourse != null && (
            <p className="tabular-nums">
              Remboursé : {montant(note.montant_rembourse)} le {date(note.remboursee_le)}
            </p>
          )}
        </div>
      </header>

      {note.commentaire && <p className="mb-4">Message : {note.commentaire}</p>}

      <table className="mb-4 w-full border-collapse text-xs">
        <thead>
          <tr className="border-b border-encre/40 text-left">
            <th className="py-1 pr-2">N°</th>
            <th className="py-1 pr-2">Date</th>
            <th className="py-1 pr-2">Commerçant</th>
            <th className="py-1 pr-2">Projet</th>
            <th className="py-1 pr-2">Poste › Détail</th>
            <th className="py-1 pr-2">Motif</th>
            {decide && <th className="py-1 pr-2">Décision</th>}
            <th className="py-1 pr-2 text-right">TVA</th>
            <th className="py-1 text-right">TTC</th>
          </tr>
        </thead>
        <tbody>
          {tickets.map((t, i) => (
            <tr key={t.id} className="border-b border-encre/12 align-top">
              <td className="py-1 pr-2">{i + 1}</td>
              <td className="whitespace-nowrap py-1 pr-2">{date(t.date_achat)}</td>
              <td className="py-1 pr-2">{t.commercant}</td>
              <td className="py-1 pr-2">{ref.nomProjet(t.projet_id)}</td>
              <td className="py-1 pr-2">
                {ref.nomPoste(t.poste_id)}
                {t.detail_id && ` › ${ref.nomDetail(t.detail_id)}`}
              </td>
              <td className="py-1 pr-2">{t.motif}</td>
              {decide && (
                <td className="py-1 pr-2">
                  {LIBELLE_DECISION[t.decision]}
                  {t.decision_motif && ` (${t.decision_motif})`}
                </td>
              )}
              <td className="whitespace-nowrap py-1 pr-2 text-right tabular-nums">{montant(t.total_tva, t.devise)}</td>
              <td className="whitespace-nowrap py-1 text-right font-medium tabular-nums">{montant(t.total_ttc, t.devise)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mb-6 max-w-md break-inside-avoid">
        <Ventilation tickets={tickets} referentiel={ref} />
      </div>

      <section>
        <h2 className="etiquette mb-2">Justificatifs</h2>
        {tickets.map((t, i) => {
          const photo = t.image_path ? photos.get(t.image_path) : undefined;
          return (
            <figure key={t.id} className="mb-6 break-inside-avoid print:break-before-page">
              <figcaption className="mb-1 font-medium">
                N° {i + 1} · {t.commercant} · {date(t.date_achat)} · {montant(t.total_ttc, t.devise)}
              </figcaption>
              {photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photo} alt={`Justificatif ${i + 1}`} className="max-h-[85vh] max-w-full border border-encre/12 object-contain" />
              ) : (
                <p className="text-muet">Pas de photo.</p>
              )}
            </figure>
          );
        })}
      </section>
    </main>
  );
}
