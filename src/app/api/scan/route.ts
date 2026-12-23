import { NextResponse } from "next/server";
import { sessionCourante } from "@/lib/supabase/server";
import { chargerProfil } from "@/lib/employeur";
import { lireTicket, type Lecture } from "@/lib/lecture-ticket";
import { chargerReferentiel, initialiserCatalogue } from "@/lib/referentiel";

export const maxDuration = 120;

const TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
type TypeImage = (typeof TYPES)[number];
const TAILLE_MAX = 8 * 1024 * 1024;

/** Nombre maximal de lectures par Claude par mois (chaque scan en déclenche une). */
const PLAFOND = Math.max(0, Number(process.env.LECTURES_IA_MAX_PAR_MOIS ?? 100) || 0);

type Supabase = NonNullable<Awaited<ReturnType<typeof sessionCourante>>>["supabase"];

async function plafondAtteint(supabase: Supabase) {
  const maintenant = new Date();
  const debutMois = new Date(Date.UTC(maintenant.getUTCFullYear(), maintenant.getUTCMonth(), 1)).toISOString();
  const { count, error } = await supabase
    .from("tickets")
    .select("id", { count: "exact", head: true })
    .gte("created_at", debutMois);
  // En cas de doute, on ne dépense pas.
  return error !== null || (count ?? 0) >= PLAFOND;
}

export async function POST(request: Request) {
  const session = await sessionCourante();
  if (!session?.declarant) {
    return NextResponse.json({ erreur: "Non autorisé" }, { status: 401 });
  }
  const { supabase, user } = session;

  const form = await request.formData();
  const fichier = form.get("photo");
  if (!(fichier instanceof File) || !TYPES.includes(fichier.type as TypeImage)) {
    return NextResponse.json({ erreur: "Photo JPEG, PNG ou WebP attendue" }, { status: 400 });
  }
  if (fichier.size > TAILLE_MAX) {
    return NextResponse.json({ erreur: "Photo trop lourde (8 Mo max)" }, { status: 413 });
  }

  await initialiserCatalogue(supabase, user.id);
  const [ref, profil] = await Promise.all([chargerReferentiel(supabase, user.id), chargerProfil(supabase)]);
  // Profil envoyé par la page de scan (celui affiché), sinon le profil actif.
  const employeurDemande = String(form.get("employeur_id") ?? "");
  const employeurId = profil.liste.some((e) => e.id === employeurDemande) ? employeurDemande : profil.actif.id;
  const projetDemande = String(form.get("projet_id") ?? "");
  const projetId = ref.projetsDe(employeurId).some((p) => p.id === projetDemande) ? projetDemande : null;

  const octets = Buffer.from(await fichier.arrayBuffer());
  const extension = fichier.type.split("/")[1];
  const chemin = `${user.id}/${crypto.randomUUID()}.${extension}`;
  const { error: errUpload } = await supabase.storage
    .from("tickets")
    .upload(chemin, octets, { contentType: fichier.type });
  if (errUpload) {
    return NextResponse.json({ erreur: "Enregistrement de la photo impossible" }, { status: 500 });
  }

  // Si la lecture échoue ou si le plafond est atteint, le ticket est quand même créé pour saisie manuelle.
  let lecture: Lecture | null = null;
  let remarque: string | null = null;
  if (await plafondAtteint(supabase)) {
    remarque = `Plafond de ${PLAFOND} lectures automatiques ce mois-ci atteint : complète les champs à la main.`;
  } else {
    try {
      const catalogue = ref.details.map((d) => ({ detail_id: d.id, poste: ref.nomPoste(d.poste_id), detail: d.nom }));
      lecture = await lireTicket(octets, fichier.type as TypeImage, catalogue);
      if (!lecture.est_un_ticket) remarque = "L'image ne ressemble pas à un ticket.";
    } catch (e) {
      console.error("lecture-ticket", e);
      remarque = "Lecture automatique impossible : complète les champs à la main.";
    }
  }

  // N'accepte qu'un détail réellement présent dans le catalogue.
  const detail = ref.details.find((d) => d.id === lecture?.detail_id) ?? null;
  const { data: ticket, error } = await supabase
    .from("tickets")
    .insert({
      employeur_id: employeurId,
      projet_id: projetId,
      poste_id: detail?.poste_id ?? null,
      detail_id: detail?.id ?? null,
      image_path: chemin,
      commercant: lecture?.commercant ?? null,
      date_achat: lecture?.date_achat && /^\d{4}-\d{2}-\d{2}$/.test(lecture.date_achat) ? lecture.date_achat : null,
      total_ttc: lecture?.total_ttc ?? null,
      total_tva: lecture?.total_tva ?? null,
      tva_par_taux: lecture?.tva_par_taux ?? [],
      devise: (lecture?.devise || "EUR").toUpperCase().slice(0, 3),
      moyen_paiement: lecture?.moyen_paiement ?? null,
      lignes: lecture?.lignes ?? [],
      remarques_lecture: [remarque, lecture?.remarques].filter(Boolean).join(" ") || null,
    })
    .select("id")
    .single();

  if (error || !ticket) {
    await supabase.storage.from("tickets").remove([chemin]);
    return NextResponse.json({ erreur: "Enregistrement du ticket impossible" }, { status: 500 });
  }
  return NextResponse.json({ id: ticket.id });
}
