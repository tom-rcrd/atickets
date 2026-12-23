"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

const COTE_MAX = 2000;

/** Réduit la photo avant envoi : plus rapide, assez nette pour la lecture. */
async function preparerPhoto(fichier: File): Promise<Blob> {
  const image = await createImageBitmap(fichier, { imageOrientation: "from-image" });
  const echelle = Math.min(1, COTE_MAX / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * echelle);
  canvas.height = Math.round(image.height * echelle);
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Conversion impossible"))), "image/jpeg", 0.85),
  );
}

async function envoyerPhoto(fichier: File, employeurId: string, projet: string): Promise<string> {
  const form = new FormData();
  form.append("employeur_id", employeurId);
  form.append("photo", await preparerPhoto(fichier), "ticket.jpg");
  if (projet) form.append("projet_id", projet);
  const rep = await fetch("/api/scan", { method: "POST", body: form });
  const json = await rep.json().catch(() => ({}));
  if (!rep.ok) throw new Error(json.erreur ?? "Envoi impossible");
  return json.id;
}

type Envoi = { nom: string; etat: "attente" | "envoi" | "ok" | "erreur"; id?: string; message?: string };

/** Les photos vont au profil affiché par la page, même si le profil change entre-temps dans un autre onglet. */
export function Scanner({ employeurId, projets }: { employeurId: string; projets: { id: string; nom: string }[] }) {
  const router = useRouter();
  const camera = useRef<HTMLInputElement>(null);
  const fichiers = useRef<HTMLInputElement>(null);
  const [projet, setProjet] = useState("");
  const [envois, setEnvois] = useState<Envoi[]>([]);
  const [survol, setSurvol] = useState(false);
  const enCours = envois.some((e) => e.etat === "envoi" || e.etat === "attente");

  async function traiter(liste: File[]) {
    const images = liste.filter((f) => f.type.startsWith("image/"));
    if (images.length === 0) return;
    // Une seule photo : on ouvre directement la fiche pour vérifier.
    if (images.length === 1) {
      setEnvois([{ nom: images[0].name, etat: "envoi" }]);
      try {
        const id = await envoyerPhoto(images[0], employeurId, projet);
        router.push(`/tickets/${id}?nouveau=1`);
      } catch (e) {
        setEnvois([{ nom: images[0].name, etat: "erreur", message: e instanceof Error ? e.message : "Erreur" }]);
      }
      return;
    }
    // Plusieurs photos : envoi l'une après l'autre, avec suivi.
    const suivi: Envoi[] = images.map((f) => ({ nom: f.name, etat: "attente" }));
    setEnvois([...suivi]);
    for (let i = 0; i < images.length; i++) {
      suivi[i] = { ...suivi[i], etat: "envoi" };
      setEnvois([...suivi]);
      try {
        suivi[i] = { ...suivi[i], etat: "ok", id: await envoyerPhoto(images[i], employeurId, projet) };
      } catch (e) {
        suivi[i] = { ...suivi[i], etat: "erreur", message: e instanceof Error ? e.message : "Erreur" };
      }
      setEnvois([...suivi]);
    }
    router.refresh();
  }

  function choisir(e: React.ChangeEvent<HTMLInputElement>) {
    const liste = Array.from(e.target.files ?? []);
    e.target.value = "";
    void traiter(liste);
  }

  return (
    <div className="flex flex-col gap-4">
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={choisir} />
      <input ref={fichiers} type="file" accept="image/jpeg,image/png,image/webp,image/heic" multiple hidden onChange={choisir} />

      <label className="flex flex-col gap-1">
        <span className="etiquette">Projet</span>
        <select className="champ" value={projet} onChange={(e) => setProjet(e.target.value)} disabled={enCours}>
          <option value="">Sans projet</option>
          {projets.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nom}
            </option>
          ))}
        </select>
      </label>

      {/* Téléphone : appareil photo en priorité */}
      <button
        onClick={() => camera.current?.click()}
        disabled={enCours}
        className="carte flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 border-2 border-dashed text-muet md:hidden"
      >
        <span aria-hidden="true" className="text-6xl leading-none font-medium text-encre">+</span>
        <span className="font-medium">{enCours ? "Lecture du ticket…" : "Prendre le ticket en photo"}</span>
        <span className="text-sm">À plat, bien éclairé, en entier dans le cadre</span>
      </button>

      {/* Ordinateur : glisser-déposer de plusieurs photos */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setSurvol(true);
        }}
        onDragLeave={() => setSurvol(false)}
        onDrop={(e) => {
          e.preventDefault();
          setSurvol(false);
          if (!enCours) void traiter(Array.from(e.dataTransfer.files));
        }}
        className={`carte hidden flex-col items-center justify-center gap-3 border-2 border-dashed p-12 text-muet md:flex ${survol ? "bg-violet" : ""}`}
      >
        <span aria-hidden="true" className="text-5xl leading-none font-medium text-encre">+</span>
        <span className="font-medium">Dépose ici les photos de tickets (plusieurs à la fois)</span>
        <button className="bouton-secondaire" onClick={() => fichiers.current?.click()} disabled={enCours}>
          Choisir des fichiers
        </button>
      </div>

      <button className="bouton-secondaire md:hidden" onClick={() => fichiers.current?.click()} disabled={enCours}>
        Depuis la galerie (une ou plusieurs)
      </button>

      {envois.length > 0 && (
        <ul className="carte divide-y divide-encre/10 text-sm">
          {envois.map((e, i) => (
            <li key={i} className="flex items-center justify-between gap-3 px-3 py-2">
              <span className="truncate">{e.nom}</span>
              <span className="shrink-0">
                {e.etat === "attente" && <span className="text-muet/70">en attente</span>}
                {e.etat === "envoi" && <span className="text-violet-encre">lecture…</span>}
                {e.etat === "ok" && (
                  <Link href={`/tickets/${e.id}`} className="action">
                    lu, vérifier
                  </Link>
                )}
                {e.etat === "erreur" && <span className="text-signal-encre">{e.message}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {envois.length > 1 && !enCours && (
        <Link href="/?note=sans" className="bouton">
          Voir les tickets
        </Link>
      )}
    </div>
  );
}
