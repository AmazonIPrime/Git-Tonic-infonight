"use client";

import { useEffect, useEffectEvent, useRef, useState, type RefObject } from "react";
import { MOTIF_VIBRATION_ALERTE, formaterHorodatage } from "@/lib/domain/qg";
import type { PositionEntrante } from "@/lib/domain/qg-contrat";
import {
  DELAI_CONFIRMATION_CHUTE_S,
  FENETRE_ANALYSE_MS,
  detecterChute,
  normeG,
  type EchantillonG,
} from "@/lib/domain/qg-chute";
import { bipSiPret, vibrer } from "@/app/qg/audio";
import { majCapteurs, magasinCapteurs, positionPourAlerte } from "./capteurs";
import { composerMessageChute, type ContactUrgence } from "./contacts-urgence";
import { BOUTON_URGENCE, BOUTON_URGENCE_SECONDAIRE, FenetreUrgence, LiensSms } from "./fenetre-urgence";
import { envoyerEvenement } from "./file-envoi";

/** Analyse de la fenêtre glissante au plus toutes les 100 ms (le capteur envoie 60 relevés par seconde). */
const PAS_ANALYSE_MS = 100;
/** Pendant « Tu es tombé ? », bip et vibration reviennent à cet intervalle. */
export const RAPPEL_CHUTE_MS = 5000;

export type ChuteEnCours = {
  /** Heure (ms) de la détection : le compte à rebours part de là, recalculé à chaque tic (minuteurs ralentis). */
  detecteeMs: number;
  /** Heure (ms) du choc : la date de l'événement envoyé au QG. */
  chocMs: number;
  position: PositionEntrante | null;
  /** Id de l'événement « chute » envoyé au QG après 30 s sans réponse ; null avant. */
  idAlerte: string | null;
  /** Id du SOS envoyé tout de suite par « J'ai besoin d'aide » ; null tant qu'il n'a pas été demandé. */
  idAide: string | null;
};

/** Secondes restantes avant l'alerte au QG. */
export function secondesRestantes(chute: ChuteEnCours, maintenantMs: number): number {
  return Math.max(0, Math.ceil((chute.detecteeMs + DELAI_CONFIRMATION_CHUTE_S * 1000 - maintenantMs) / 1000));
}

/**
 * Détection de chute (accéléromètre avec gravité) tant que la télé-assistance est active, pause comprise : une chute
 * au camp est réelle. Une chute ouvre « Tu es tombé ? » ; sans réponse en DELAI_CONFIRMATION_CHUTE_S, l'événement
 * « chute » part au QG (avec la position) ; « J'ai besoin d'aide » envoie tout de suite un SOS avec la position (la chute
 * n'est alors plus envoyée à part) ; « Je vais bien » envoie « chute_annulee » (ou rien si l'alerte est partie, ou
 * l'annulation du SOS demandé) puis un check-in, qui clôt la chute au QG.
 */
export function useChute(active: boolean, contexte: RefObject<AudioContext | null>) {
  const tampon = useRef<EchantillonG[]>([]);
  const derniereAnalyse = useRef(0);
  const [chute, setChute] = useState<ChuteEnCours | null>(null);
  const [maintenant, setMaintenant] = useState(0);

  const alerter = useEffectEvent(() => {
    vibrer([...MOTIF_VIBRATION_ALERTE]);
    bipSiPret(contexte);
  });

  const surDetection = useEffectEvent((chocMs: number) => {
    tampon.current = [];
    if (chute !== null) return;
    const detecteeMs = Date.now();
    setChute({ detecteeMs, chocMs, position: magasinCapteurs.lire().position, idAlerte: null, idAide: null });
    setMaintenant(detecteeMs);
    alerter();
    void positionPourAlerte(detecteeMs).then((position) => {
      if (position) setChute((c) => (c?.detecteeMs === detecteeMs && c.idAlerte === null ? { ...c, position } : c));
    });
  });

  useEffect(() => {
    if (!active) return;
    function surMouvement(e: DeviceMotionEvent) {
      const g = normeG(e.accelerationIncludingGravity);
      if (g === null) {
        majCapteurs({ chute: "indisponible" });
        return;
      }
      majCapteurs({ chute: "actif" });
      const t = Date.now();
      const releves = tampon.current.filter((r) => t - r.t <= FENETRE_ANALYSE_MS);
      releves.push({ t, g });
      tampon.current = releves;
      if (t - derniereAnalyse.current < PAS_ANALYSE_MS) return;
      derniereAnalyse.current = t;
      const resultat = detecterChute(releves);
      if (resultat.chute && resultat.instantChocMs !== null) surDetection(resultat.instantChocMs);
    }
    globalThis.addEventListener("devicemotion", surMouvement);
    return () => globalThis.removeEventListener("devicemotion", surMouvement);
  }, [active]);

  const tic = useEffectEvent(() => {
    const ms = Date.now();
    setMaintenant(ms);
    if (chute === null) return;
    if (chute.idAlerte === null && chute.idAide === null && secondesRestantes(chute, ms) === 0) {
      const idAlerte = envoyerEvenement("chute", { position: chute.position, date: chute.chocMs });
      setChute({ ...chute, idAlerte });
    }
    if (Math.floor((ms - chute.detecteeMs) / 1000) % (RAPPEL_CHUTE_MS / 1000) === 0) alerter();
  });

  const enCours = chute !== null;
  useEffect(() => {
    if (!enCours) return;
    const intervalle = setInterval(tic, 1000);
    return () => clearInterval(intervalle);
  }, [enCours]);

  function demanderAide() {
    if (chute === null || chute.idAide !== null) return;
    const idAide = envoyerEvenement("sos", { position: chute.position });
    setChute({ ...chute, idAide });
  }

  function repondre() {
    if (chute?.idAide) envoyerEvenement("sos_annule", { cible: chute.idAide, position: chute.position });
    else if (chute?.idAlerte === null) envoyerEvenement("chute_annulee", { position: chute.position });
    envoyerEvenement("checkin", { position: chute?.position ?? null });
    tampon.current = [];
    setChute(null);
    vibrer(0);
  }

  return { chute, maintenant, repondre, demanderAide };
}

/** Annonces vocales (lecteur d'écran) : pas chaque seconde, seulement aux paliers. */
function annonce(restant: number, alerte: boolean, aide: boolean): string {
  if (aide) return "Ta demande d'aide est envoyée au QG.";
  if (alerte) return "Le QG est alerté.";
  if (restant > 10) return `Sans réponse dans ${DELAI_CONFIRMATION_CHUTE_S} secondes, le QG sera alerté.`;
  return "Plus que 10 secondes avant l'alerte au QG.";
}

/** Écran « Tu es tombé ? » avec son compte à rebours. */
export function FenetreChute({
  chute,
  maintenantMs,
  repondre,
  demanderAide,
  contacts,
}: Readonly<{
  chute: ChuteEnCours;
  maintenantMs: number;
  repondre: () => void;
  demanderAide: () => void;
  contacts: readonly ContactUrgence[];
}>) {
  const restant = secondesRestantes(chute, maintenantMs);
  const aide = chute.idAide !== null;
  const alerte = chute.idAlerte !== null;
  const position = chute.position ? { latitude: chute.position.lat, longitude: chute.position.lon } : null;
  return (
    <FenetreUrgence
      id="chute"
      titre="Tu es tombé ?"
      description={
        <>
          <p>Le téléphone a détecté une chute à {formaterHorodatage(new Date(chute.chocMs), { jour: false })}.</p>
          {aide && <p className="mt-3 font-semibold">Ta demande d&apos;aide est envoyée au QG avec ta position. Touche « Je vais bien » pour l&apos;annuler.</p>}
          {!aide && alerte && <p className="mt-3 font-semibold">Pas de réponse : le QG est alerté. Touche le bouton pour le rassurer.</p>}
          {!aide && !alerte && (
            <p className="mt-3">
              Alerte au QG dans{" "}
              <span role="timer" aria-live="off" className="text-5xl font-semibold tabular-nums">
                {restant}
              </span>{" "}
              s
            </p>
          )}
        </>
      }
    >
      <p aria-live="assertive" className="sr-only">
        {annonce(restant, alerte, aide)}
      </p>
      <button type="button" onClick={repondre} className={BOUTON_URGENCE}>
        Je vais bien
      </button>
      {!aide && (
        <button type="button" onClick={demanderAide} className={BOUTON_URGENCE_SECONDAIRE}>
          J&apos;ai besoin d&apos;aide
        </button>
      )}
      <LiensSms contacts={contacts} message={composerMessageChute(chute.chocMs, position)} intro="Préviens aussi tes contacts :" />
    </FenetreUrgence>
  );
}
