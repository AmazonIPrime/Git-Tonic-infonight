"use client";

import { useEffect, useRef, useState } from "react";
import { BORNES } from "@/lib/domain/sante";
import { mesurerPouls, moyenneCouleurs, PARAMETRES_POULS, resumeMesure, type Echantillon, type MesurePouls } from "@/lib/domain/sante-pouls";
import { CHAMP } from "./champs";

/** Image réduite à 40 x 40 pixels : assez pour la moyenne du rouge, léger pour le téléphone. */
const TAILLE = 40;
/** Environ 30 images lues par seconde. */
const PAS_MS = 1000 / 30;
const DUREE_MS = PARAMETRES_POULS.dureeMesureMs;
const SECONDES = Math.ceil(DUREE_MS / 1000);

const SANS_CAMERA = "Ce navigateur ne donne pas accès à la caméra : saisis ton pouls à la main.";
const ACCES_REFUSE = "Accès à la caméra refusé : autorise-le dans les réglages du navigateur, ou saisis ton pouls à la main.";
const CAMERA_INDISPONIBLE = "Caméra indisponible : saisis ton pouls à la main.";
const IMAGE_ILLISIBLE = "Lecture de l'image impossible : saisis ton pouls à la main.";

type Etat =
  | { etape: "repos" }
  | { etape: "demarrage" }
  | { etape: "mesure"; restant: number; flash: boolean }
  | { etape: "resultat"; mesure: MesurePouls }
  | { etape: "indisponible"; message: string };

/** Une mesure en cours : son flux caméra et sa boucle d'images, à couper ensemble. */
type Session = { actif: boolean; flux: MediaStream | null; image: number | null };

/** Coupe toutes les pistes (la caméra, et avec elle le flash) et la boucle d'images. */
function couper(session: Session | null) {
  if (!session) return;
  session.actif = false;
  if (session.image !== null) cancelAnimationFrame(session.image);
  session.image = null;
  for (const piste of session.flux?.getTracks() ?? []) piste.stop();
  session.flux = null;
}

function messageErreur(erreur: unknown): string {
  const nom = typeof erreur === "object" && erreur !== null && "name" in erreur ? erreur.name : "";
  return nom === "NotAllowedError" || nom === "SecurityError" ? ACCES_REFUSE : CAMERA_INDISPONIBLE;
}

/** Allume le flash si la piste le permet ; false sinon (la consigne demande alors une lumière). */
async function allumerFlash(piste: MediaStreamTrack | undefined): Promise<boolean> {
  const capacites: (MediaTrackCapabilities & { torch?: boolean }) | undefined = piste?.getCapabilities?.();
  if (!piste || !capacites?.torch) return false;
  const torche: MediaTrackConstraintSet & { torch: boolean } = { torch: true };
  try {
    await piste.applyConstraints({ advanced: [torche] });
    return true;
  } catch {
    return false;
  }
}

type Lecture = { video: HTMLVideoElement; contexte: CanvasRenderingContext2D; flash: boolean };

/**
 * Lit environ 30 images par seconde pendant la durée de la mesure, puis coupe la caméra et calcule.
 * Le compte à rebours part de la première image reçue.
 */
function lireImages(session: Session, { video, contexte, flash }: Lecture, afficher: (etat: Etat) => void, fin: (mesure: MesurePouls) => void) {
  const echantillons: Echantillon[] = [];
  let debut: number | null = null;
  let restant = SECONDES;
  const lire = () => {
    if (!session.actif) return;
    const maintenant = performance.now();
    const derniere = echantillons.at(-1)?.t ?? -Infinity;
    if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && maintenant - derniere >= PAS_MS * 0.9) {
      debut ??= maintenant;
      contexte.drawImage(video, 0, 0, TAILLE, TAILLE);
      echantillons.push({ t: maintenant, ...moyenneCouleurs(contexte.getImageData(0, 0, TAILLE, TAILLE).data) });
      if (maintenant - debut >= DUREE_MS) {
        couper(session);
        fin(mesurerPouls(echantillons));
        return;
      }
      const secondes = Math.ceil((DUREE_MS - (maintenant - debut)) / 1000);
      if (secondes !== restant) afficher({ etape: "mesure", restant: secondes, flash });
      restant = secondes;
    }
    session.image = requestAnimationFrame(lire);
  };
  session.image = requestAnimationFrame(lire);
}

function Consigne({ etat, onAnnuler }: Readonly<{ etat: Extract<Etat, { etape: "demarrage" | "mesure" }>; onAnnuler: () => void }>) {
  return (
    <div className="flex flex-col gap-2" aria-live="polite">
      {etat.etape === "demarrage" ? (
        <p>Ouverture de la caméra…</p>
      ) : (
        <>
          <p className="text-3xl font-bold">{etat.restant} s</p>
          <p className="font-bold">
            {etat.flash
              ? "Pose le bout du doigt sur la caméra et le flash, ne bouge plus."
              : "Flash indisponible : mets-toi face à une lumière, pose le bout du doigt sur la caméra, ne bouge plus."}
          </p>
        </>
      )}
      <button type="button" onClick={onAnnuler} className="rounded border-2 px-4 py-4 text-xl font-bold">
        Annuler
      </button>
    </div>
  );
}

function Resultat({ etat }: Readonly<{ etat: Extract<Etat, { etape: "resultat" | "indisponible" }> }>) {
  if (etat.etape === "indisponible") return <p role="alert">{etat.message}</p>;
  if (!etat.mesure.ok) return <p role="alert">{resumeMesure(etat.mesure)}</p>;
  return (
    <p role="status">
      <strong>{resumeMesure(etat.mesure)}.</strong> Valeur reportée dans le champ, corrige-la si besoin.
    </p>
  );
}

/**
 * Mesure du pouls par la caméra arrière, flash allumé (photopléthysmographie).
 * La caméra et le flash sont coupés à la fin, sur « Annuler » et quand le composant disparaît.
 */
export function PoulsCamera({ onMesure }: Readonly<{ onMesure: (bpm: number) => void }>) {
  const [etat, setEtat] = useState<Etat>({ etape: "repos" });
  const video = useRef<HTMLVideoElement>(null);
  const sessions = useRef<{ courante: Session | null }>({ courante: null });

  useEffect(() => {
    const suivi = sessions.current;
    return () => couper(suivi.courante);
  }, []);

  async function demarrer() {
    couper(sessions.current.courante);
    const session: Session = { actif: true, flux: null, image: null };
    sessions.current.courante = session;
    if (!navigator.mediaDevices?.getUserMedia) {
      setEtat({ etape: "indisponible", message: SANS_CAMERA });
      return;
    }
    setEtat({ etape: "demarrage" });
    let flux: MediaStream;
    try {
      flux = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
    } catch (erreur) {
      if (session.actif) setEtat({ etape: "indisponible", message: messageErreur(erreur) });
      return;
    }
    session.flux = flux;
    const flash = session.actif && (await allumerFlash(flux.getVideoTracks()[0]));
    if (!session.actif) {
      couper(session);
      return;
    }
    const contexte = Object.assign(document.createElement("canvas"), { width: TAILLE, height: TAILLE }).getContext("2d", { willReadFrequently: true });
    if (!video.current || !contexte) {
      couper(session);
      setEtat({ etape: "indisponible", message: IMAGE_ILLISIBLE });
      return;
    }
    video.current.srcObject = flux;
    await video.current.play().catch(() => undefined);
    if (!session.actif) return;
    setEtat({ etape: "mesure", restant: SECONDES, flash });
    lireImages(session, { video: video.current, contexte, flash }, setEtat, (mesure) => {
      setEtat({ etape: "resultat", mesure });
      if (mesure.ok) onMesure(mesure.bpm);
    });
  }

  function annuler() {
    couper(sessions.current.courante);
    setEtat({ etape: "repos" });
  }

  const enCours = etat.etape === "demarrage" || etat.etape === "mesure";
  return (
    <div className="flex flex-col gap-2 rounded border-2 p-3">
      <video ref={video} muted playsInline aria-hidden="true" className={enCours ? "h-16 w-16 rounded object-cover" : "hidden"} />
      {enCours ? (
        <Consigne etat={etat} onAnnuler={annuler} />
      ) : (
        <>
          {etat.etape !== "repos" && <Resultat etat={etat} />}
          <button type="button" onClick={demarrer} className="rounded border-2 px-4 py-4 text-xl font-bold">
            {etat.etape === "repos" ? "Mesurer mon pouls avec la caméra" : "Réessayer la mesure par la caméra"}
          </button>
        </>
      )}
    </div>
  );
}

/**
 * Champ de la fréquence cardiaque, prérempli par une mesure réussie de la caméra et toujours corrigeable.
 * La source envoyée reste « camera » tant que l'explorateur ne retouche pas la valeur mesurée.
 */
export function ChampPouls() {
  const { min, max } = BORNES.frequenceCardiaque;
  const champ = useRef<HTMLInputElement>(null);
  const [mesuree, setMesuree] = useState(false);

  useEffect(() => {
    const formulaire = champ.current?.form;
    const oublier = () => setMesuree(false);
    formulaire?.addEventListener("reset", oublier);
    return () => formulaire?.removeEventListener("reset", oublier);
  }, []);

  function reporter(bpm: number) {
    if (champ.current) champ.current.value = String(bpm);
    setMesuree(true);
  }

  return (
    <>
      <label>
        Fréquence cardiaque au repos (bpm)
        <input ref={champ} className={CHAMP} name="frequenceCardiaque" type="number" min={min} max={max} step="1" required onInput={() => setMesuree(false)} />
      </label>
      <input type="hidden" name="sourcePouls" value={mesuree ? "camera" : "saisie"} />
      {mesuree && <p>Valeur mesurée par la caméra.</p>}
      <PoulsCamera onMesure={reporter} />
    </>
  );
}
