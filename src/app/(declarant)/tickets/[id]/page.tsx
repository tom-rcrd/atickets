import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { ChoixClassement, lireClassement } from "@/components/choix-classement";
import { Message, texteErreur } from "@/components/message";
import { BadgeStatut } from "@/components/recap";
import { chargerProfil } from "@/lib/employeur";
import { CHAMPS_TICKET, LIBELLE_DECISION, montant, type StatutNote, type Ticket } from "@/lib/format";
import { chargerReferentiel } from "@/lib/referentiel";
import { exigerDeclarant } from "@/lib/supabase/server";

const nombre = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").replace(",", ".").trim();
  return s === "" || Number.isNaN(Number(s)) ? null : Number(s);
};
const texte = (v: FormDataEntryValue | null, max = 500) => String(v ?? "").trim().slice(0, max) || null;

async function enregistrer(id: string, formData: FormData) {
  "use server";
  const { supabase, user } = await exigerDeclarant();
  const [ref, profil, { data: actuel }] = await Promise.all([
    chargerReferentiel(supabase, user.id),
    chargerProfil(supabase),
    supabase.from("tickets").select("employeur_id, note_id").eq("id", id).maybeSingle(),
  ]);
  if (!actuel) redirect("/");
  const dateAchat = String(formData.get("date_achat") ?? "");
  // Déplacer vers un autre employeur : hors note uniquement, et le projet (de l'ancien employeur) est retiré.
  const employeurDemande = String(formData.get("employeur_id") ?? actuel.employeur_id);
  const employeur = profil.liste.some((e) => e.id === employeurDemande) ? employeurDemande : actuel.employeur_id;
  const deplace = employeur !== actuel.employeur_id;
  if (deplace && actuel.note_id) {
    redirect(`/tickets/${id}?erreur=${encodeURIComponent("Retire d'abord ce ticket de sa note de frais pour changer d'employeur.")}`);
  }
  const projet = deplace ? "" : String(formData.get("projet_id") ?? "");
  const { error } = await supabase
    .from("tickets")
    .update({
      commercant: texte(formData.get("commercant"), 200),
      date_achat: /^\d{4}-\d{2}-\d{2}$/.test(dateAchat) ? dateAchat : null,
      total_ttc: nombre(formData.get("total_ttc")),
      total_tva: nombre(formData.get("total_tva")),
      devise: (texte(formData.get("devise"), 3) ?? "EUR").toUpperCase(),
      moyen_paiement: texte(formData.get("moyen_paiement"), 20),
      employeur_id: employeur,
      projet_id: ref.projetsDe(employeur).some((p) => p.id === projet) ? projet : null,
      ...lireClassement(String(formData.get("classement") ?? ""), ref),
      motif: texte(formData.get("motif"), 300),
      notes: texte(formData.get("notes"), 2000),
      statut: "valide",
    })
    .eq("id", id);
  if (error) redirect(`/tickets/${id}?erreur=${encodeURIComponent(texteErreur(error))}`);
  revalidatePath("/", "layout");
  redirect(String(formData.get("suite") ?? "") === "scanner" ? "/scanner" : "/");
}

async function supprimer(id: string) {
  "use server";
  const { supabase } = await exigerDeclarant();
  const { data } = await supabase.from("tickets").select("image_path").eq("id", id).single();
  const { error } = await supabase.from("tickets").delete().eq("id", id);
  if (error) redirect(`/tickets/${id}?erreur=${encodeURIComponent(texteErreur(error))}`);
  if (data?.image_path) await supabase.storage.from("tickets").remove([data.image_path]);
  revalidatePath("/", "layout");
  redirect("/");
}

export default async function PageTicket({ params, searchParams }: PageProps<"/tickets/[id]">) {
  const { id } = await params;
  const { erreur, nouveau } = (await searchParams) as { erreur?: string; nouveau?: string };
  const { supabase, user } = await exigerDeclarant();
  const [{ data }, ref, profil] = await Promise.all([
    supabase.from("tickets").select(CHAMPS_TICKET).eq("id", id).maybeSingle(),
    chargerReferentiel(supabase, user.id),
    chargerProfil(supabase),
  ]);
  if (!data) notFound();
  const t = data as Ticket;
  const { data: note } = t.note_id
    ? await supabase.from("notes_frais").select("id, titre, statut").eq("id", t.note_id).maybeSingle()
    : { data: null };
  const verrouille = !!note && note.statut !== "brouillon";
  const photo = t.image_path
    ? (await supabase.storage.from("tickets").createSignedUrl(t.image_path, 600)).data?.signedUrl
    : null;

  return (
    <div className="page">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="titre-page">{t.commercant || "Nouveau ticket"}</h1>
        {note && (
          <Link href={`/notes/${note.id}`} className="flex items-center gap-2 text-sm">
            <span className="text-muet">{note.titre}</span>
            <BadgeStatut statut={note.statut as StatutNote} />
          </Link>
        )}
      </div>
      <Message erreur={erreur} />
      {t.remarques_lecture && <p className="bande bg-soleil">{t.remarques_lecture}</p>}
      {verrouille && (
        <p className="bande bg-azur">
          Ce ticket fait partie d&apos;une note de frais soumise : il n&apos;est plus modifiable.
          {t.decision !== "en_attente" && (
            <>
              {" "}
              Décision : <strong>{LIBELLE_DECISION[t.decision]}</strong>
              {t.decision_motif && ` (${t.decision_motif})`}.
            </>
          )}
        </p>
      )}

      <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        {photo && (
          <a href={photo} target="_blank" rel="noreferrer" className="carte block self-start p-2 md:sticky md:top-20">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo} alt="Photo du ticket" className="max-h-[75dvh] w-full object-contain" />
          </a>
        )}

        <form action={enregistrer.bind(null, t.id)} className="flex flex-col gap-3">
          <fieldset disabled={verrouille} className="flex flex-col gap-3">
            <Champ label="Commerçant">
              <input name="commercant" defaultValue={t.commercant ?? ""} className="champ" />
            </Champ>
            {profil.liste.length > 1 && (
              <Champ label="Employeur">
                <select name="employeur_id" defaultValue={t.employeur_id} disabled={!!t.note_id} className="champ">
                  {profil.liste.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.nom}
                    </option>
                  ))}
                </select>
                <span className="text-xs text-muet">
                  {t.note_id ? "Dans une note de frais : employeur fixé." : "Changer d'employeur retire le projet."}
                </span>
              </Champ>
            )}
            <div className="grid grid-cols-2 gap-3">
              <Champ label="Projet">
                <select name="projet_id" defaultValue={t.projet_id ?? ""} className="champ">
                  <option value="">Sans projet</option>
                  {ref.projetsDe(t.employeur_id).filter((p) => !p.archive || p.id === t.projet_id).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nom}
                    </option>
                  ))}
                </select>
              </Champ>
              <Champ label="Poste › Détail">
                <ChoixClassement referentiel={ref} defaut={t} />
              </Champ>
            </div>
            <Champ label="Motif (pour l'employeur)">
              <input name="motif" defaultValue={t.motif ?? ""} placeholder="ex. repas client, parking chantier…" className="champ" />
            </Champ>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Champ label="Date">
                <input type="date" name="date_achat" defaultValue={t.date_achat ?? ""} className="champ" />
              </Champ>
              <Champ label="Total TTC">
                <input name="total_ttc" inputMode="decimal" defaultValue={t.total_ttc ?? ""} className="champ" />
              </Champ>
              <Champ label="dont TVA">
                <input name="total_tva" inputMode="decimal" defaultValue={t.total_tva ?? ""} className="champ" />
              </Champ>
              <Champ label="Devise">
                <input name="devise" maxLength={3} defaultValue={t.devise} className="champ uppercase" />
              </Champ>
              <Champ label="Paiement">
                <select name="moyen_paiement" defaultValue={t.moyen_paiement ?? ""} className="champ">
                  <option value="">—</option>
                  <option value="carte">carte</option>
                  <option value="especes">espèces</option>
                  <option value="cheque">chèque</option>
                  <option value="virement">virement</option>
                  <option value="autre">autre</option>
                </select>
              </Champ>
            </div>
            {t.tva_par_taux.length > 0 && (
              <div className="bande bg-surface">
                <p className="etiquette mb-1">TVA lue par taux</p>
                {t.tva_par_taux.map((l, i) => (
                  <p key={i} className="flex justify-between tabular-nums">
                    <span>{l.taux} %</span>
                    <span>
                      base {montant(l.base_ht, t.devise)} · TVA {montant(l.tva, t.devise)}
                    </span>
                  </p>
                ))}
              </div>
            )}
            <Champ label="Notes personnelles">
              <textarea name="notes" rows={2} defaultValue={t.notes ?? ""} className="champ" />
            </Champ>
            {!verrouille && (
              <div className="flex flex-wrap gap-2">
                <button className="bouton flex-1">Valider</button>
                {nouveau && (
                  <button name="suite" value="scanner" className="bouton-secondaire flex-1">
                    Valider et scanner le suivant
                  </button>
                )}
              </div>
            )}
          </fieldset>
        </form>
      </div>

      {t.lignes.length > 0 && (
        <section className="carte p-4">
          <h2 className="etiquette mb-2">Articles lus sur le ticket</h2>
          <ul className="divide-y divide-encre/10 text-sm">
            {t.lignes.map((l, i) => (
              <li key={i} className="flex justify-between gap-3 py-1.5">
                <span>
                  {l.quantite && l.quantite !== 1 ? `${l.quantite} × ` : ""}
                  {l.libelle}
                </span>
                <span className="tabular-nums">{montant(l.prix_total, t.devise)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!verrouille && (
        <details className="text-sm">
          <summary className="action-danger">Supprimer ce ticket…</summary>
          <form action={supprimer.bind(null, t.id)} className="mt-2">
            <button className="bouton-danger">Confirmer la suppression</button>
          </form>
        </details>
      )}
    </div>
  );
}

function Champ({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="etiquette">{label}</span>
      {children}
    </label>
  );
}
