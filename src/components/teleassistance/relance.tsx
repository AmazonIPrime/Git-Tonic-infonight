"use client";

import { useEffect, useEffectEvent, useRef, useState, type RefObject } from "react";
import {
  MOTIF_VIBRATION_ALERTE,
  RAPPEL_RELANCE_MS,
  SEUIL_MOUVEMENT,
  avancerRelance,
  formaterHorodatage,
  intensiteMouvement,
  relanceDue,
  suiviDepuis,
  type EtatRelance,
  type SuiviRelance,
} from "@/lib/domain/qg";
import { pauseEnCours } from "@/lib/domain/qg-telephone";
import { bipSiPret, vibrer } from "@/app/qg/audio";
import { magasinCapteurs, useCapteurs } from "./capteurs";
import { composerMessageUrgence, type ContactUrgence } from "./contacts-urgence";
import { BOUTON_URGENCE, BOUTON_URGENCE_SECONDAIRE, FenetreUrgence, LiensSms } from "./fenetre-urgence";
import { envoyerEvenement, useFileEnvoi, magasinFile } from "./file-envoi";
import { useMagasin } from "./magasin";
import { magasinPause } from "./reglages-memorises";

const heure = (ms: number) => formaterHorodatage(new Date(ms), { jour: false });

/** Relance affichée : son état, le dernier signe de vie local qu'elle rappelle, et l'id de l'alerte envoyée au QG. */
export type RelanceAffichee = {
  etat: EtatRelance;
  dernierSigneMs: number;
  idAlerte: string | null;
  /** Id du SOS envoyé tout de suite par « J'ai besoin d'aide » ; null tant qu'il n'a pas été demandé. */
  idAide: string | null;
};

function estVisible(): boolean {
  return document.visibilityState === "visible";
}

/**
 * Relance « Tout va bien ? » (surveillance active) : sans signe de vie local (mouvement net, toucher, touche) depuis
 * RELANCE_INACTIVITE_MIN, elle s'affiche, vibre et bipe toutes les RAPPEL_RELANCE_MS ; sans réponse DELAI_REPONSE_MIN
 * après l'avoir vue, le QG est prévenu par la file (événement relance_sans_reponse). La réponse part en check-in.
 * Aucune relance pendant une pause « Je suis au camp » (la chute et le SOS, eux, restent actifs).
 */
export function useRelance(active: boolean, contexte: RefObject<AudioContext | null>) {
  const suivi = useRef<SuiviRelance>(suiviDepuis(0));
  const [relance, setRelance] = useState<RelanceAffichee | null>(null);

  const verifier = useEffectEvent((retourVisible: boolean) => {
    const maintenant = Date.now();
    if (pauseEnCours(magasinPause.lire(), maintenant)) {
      suivi.current = suiviDepuis(maintenant);
      setRelance(null);
      return;
    }
    const pas = avancerRelance(suivi.current, { maintenantMs: maintenant, visible: estVisible(), retourVisible });
    suivi.current = pas.suivi;
    if (pas.etat.phase === "calme") {
      setRelance(null);
      return;
    }
    let idAlerte = relance?.idAlerte ?? null;
    if (pas.etat.declarer) {
      suivi.current = { ...suivi.current, declaree: true };
      idAlerte = envoyerEvenement("relance_sans_reponse", { position: magasinCapteurs.lire().position });
    }
    setRelance({ etat: pas.etat, dernierSigneMs: pas.suivi.dernierSigneMs, idAlerte, idAide: relance?.idAide ?? null });
    vibrer([...MOTIF_VIBRATION_ALERTE]);
    bipSiPret(contexte);
  });

  // Un mouvement ou un toucher remet le compteur à zéro tant que la relance n'est pas due. Ensuite, seul
  // « Oui, je vais bien » y répond : un téléphone secoué dans un sac ne prouve pas que l'explorateur est conscient.
  const noterSigne = useEffectEvent(() => {
    const maintenant = Date.now();
    if (!relanceDue(suivi.current.dernierSigneMs, maintenant)) suivi.current = suiviDepuis(maintenant);
    else if (relance === null) verifier(false);
  });

  useEffect(() => {
    if (!active) return;
    suivi.current = suiviDepuis(Date.now());
    function surVisibilite() {
      if (estVisible()) verifier(true);
    }
    function surGeste() {
      noterSigne();
    }
    function surMouvement(evenement: DeviceMotionEvent) {
      const intensite = intensiteMouvement(evenement.acceleration, evenement.accelerationIncludingGravity);
      if (intensite !== null && intensite >= SEUIL_MOUVEMENT) noterSigne();
    }
    const intervalle = setInterval(() => verifier(false), RAPPEL_RELANCE_MS);
    document.addEventListener("visibilitychange", surVisibilite);
    document.addEventListener("pointerdown", surGeste);
    document.addEventListener("keydown", surGeste);
    globalThis.addEventListener("devicemotion", surMouvement);
    return () => {
      clearInterval(intervalle);
      document.removeEventListener("visibilitychange", surVisibilite);
      document.removeEventListener("pointerdown", surGeste);
      document.removeEventListener("keydown", surGeste);
      globalThis.removeEventListener("devicemotion", surMouvement);
    };
  }, [active]);

  // « J'ai besoin d'aide » : le SOS part tout de suite, sans attendre la fin du délai de réponse.
  function demanderAide() {
    if (relance === null || relance.idAide !== null) return;
    const idAide = envoyerEvenement("sos", { position: magasinCapteurs.lire().position });
    setRelance({ ...relance, idAide });
  }

  function repondre() {
    const position = magasinCapteurs.lire().position;
    suivi.current = suiviDepuis(Date.now());
    if (relance?.idAide) envoyerEvenement("sos_annule", { cible: relance.idAide, position });
    setRelance(null);
    vibrer(0);
    envoyerEvenement("checkin", { position });
  }

  // Relance coupée (télé-assistance arrêtée) : plus rien à l'écran.
  return { relance: active ? relance : null, repondre, demanderAide };
}

function detailRelance(relance: RelanceAffichee, enFile: boolean, echec: boolean): string {
  const { etat } = relance;
  if (relance.idAide !== null) return "Ta demande d'aide est envoyée au QG. Touche « Oui, je vais bien » pour l'annuler.";
  if (relance.idAlerte !== null) {
    if (!enFile) return "Pas de réponse : le QG est alerté. Touche le bouton pour le rassurer.";
    return echec
      ? "QG pas encore prévenu (pas de réseau) : l'alerte partira dès le retour du réseau."
      : "Pas de réponse : alerte en cours d'envoi au QG…";
  }
  if (etat.limiteReponseMs === null) return "Réponds dès que tu vois ce message.";
  return `Sans réponse avant ${heure(etat.limiteReponseMs)}, le QG sera alerté.`;
}

/** Écran « Tout va bien ? ». */
export function FenetreRelance({
  relance,
  repondre,
  demanderAide,
  contacts,
}: Readonly<{ relance: RelanceAffichee; repondre: () => void; demanderAide: () => void; contacts: readonly ContactUrgence[] }>) {
  const { echec } = useFileEnvoi();
  const file = useMagasin(magasinFile);
  const enFile = relance.idAlerte !== null && file.some((e) => e.donnee.id === relance.idAlerte);
  const { position } = useCapteurs();
  const message = composerMessageUrgence(
    relance.dernierSigneMs,
    position ? { latitude: position.lat, longitude: position.lon } : null,
  );
  return (
    <FenetreUrgence
      id="relance"
      titre="Tout va bien ?"
      description={
        <>
          <p>Aucun mouvement ni toucher depuis {heure(relance.dernierSigneMs)}.</p>
          <p className="mt-3 font-semibold">{detailRelance(relance, enFile, echec)}</p>
        </>
      }
    >
      <button type="button" onClick={repondre} className={BOUTON_URGENCE}>
        Oui, je vais bien
      </button>
      {relance.idAide === null && (
        <button type="button" onClick={demanderAide} className={BOUTON_URGENCE_SECONDAIRE}>
          J&apos;ai besoin d&apos;aide
        </button>
      )}
      <LiensSms contacts={contacts} message={message} intro="Besoin d'aide ou pas de réseau ? Préviens :" />
    </FenetreUrgence>
  );
}
