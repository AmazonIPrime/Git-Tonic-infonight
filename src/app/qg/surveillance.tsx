"use client";

import { startTransition, useEffect, useEffectEvent, useRef, useState, useTransition } from "react";
import {
  DELAI_REPONSE_MIN,
  MOTIF_VIBRATION_ALERTE,
  RAPPEL_RELANCE_MS,
  RELANCE_INACTIVITE_MIN,
  SEUIL_MOUVEMENT,
  absenceADeclarer,
  evaluerRelance,
  formaterHorodatage,
  intensiteMouvement,
  signeLocalPrisEnCompte,
  type EtatRelance,
} from "@/lib/domain/qg";
import { signalerBienEtre, signalerRelanceSansReponse } from "./actions";
import { bipSiPret, useAudioDebloque, vibrer, type EtatSon } from "./audio";
import { creerChoixMemorise, useChoixMemorise } from "./choix-memorise";
import { useVerrouEcran, type EtatVerrou } from "./verrou-ecran";

/** Choix mémorisé sur le téléphone de l'explorateur : « oui » quand la surveillance active est en marche. */
export const CLE_SURVEILLANCE = "qg-surveillance-active";
const choixSurveillance = creerChoixMemorise(CLE_SURVEILLANCE);

const MESSAGES_VERROU: Record<EtatVerrou, string> = {
  attente: "",
  actif: "L'écran reste allumé pendant la surveillance.",
  refuse:
    "Le téléphone refuse de garder l'écran allumé (économie d'énergie ?) : écran verrouillé, la relance attend ton retour sur l'appli.",
  indisponible: "Ce navigateur ne sait pas garder l'écran allumé : écran verrouillé, la relance attend ton retour sur l'appli.",
};

const MESSAGES_SON: Record<EtatSon, string> = {
  bloque: "Touche l'écran une fois pour autoriser le bip de la relance.",
  pret: "",
  impossible: "Ce navigateur ne sait pas jouer de son : seule la vibration te relancera.",
};

const heure = (ms: number) => formaterHorodatage(new Date(ms), { jour: false });

function detailRelance(relance: EtatRelance, messageQg: string): string {
  if (relance.phase === "relance") return `Sans réponse avant ${heure(relance.limiteReponseMs)}, le QG sera alerté.`;
  return messageQg || "Pas de réponse : alerte en cours d'envoi au QG…";
}

function FenetreRelance({
  relance,
  messageQg,
  repondre,
}: Readonly<{ relance: EtatRelance; messageQg: string; repondre: () => void }>) {
  const depuis = heure(relance.relanceMs - RELANCE_INACTIVITE_MIN * 60_000);
  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="titre-relance"
      aria-describedby="detail-relance"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-8 bg-red-700 p-6 text-center text-white"
    >
      <h2 id="titre-relance" className="text-5xl font-bold">
        Tout va bien ?
      </h2>
      <p className="text-xl">Aucun mouvement ni toucher depuis {depuis}.</p>
      <button
        type="button"
        onClick={repondre}
        className="w-full rounded border-8 border-white bg-white px-4 py-16 text-4xl font-bold text-red-700"
      >
        Oui, je vais bien
      </button>
      <p id="detail-relance" className="text-xl font-bold">
        {detailRelance(relance, messageQg)}
      </p>
    </div>
  );
}

/**
 * Surveillance active, sur le téléphone de l'explorateur : sans signe de vie local (mouvement, toucher, check-in,
 * test) depuis RELANCE_INACTIVITE_MIN, demande « Tout va bien ? » en plein écran, vibre et bipe toutes les
 * RAPPEL_RELANCE_MS. Sans réponse après DELAI_REPONSE_MIN, prévient le QG. Tout se recalcule depuis les horodatages :
 * minuteurs ralentis en arrière-plan ou écran verrouillé, on rattrape au retour (visibilitychange).
 */
export function Surveillance() {
  const active = useChoixMemorise(choixSurveillance);
  const { son, contexte, debloquer, fermer } = useAudioDebloque(active);
  const verrou = useVerrouEcran(active);
  const dernierSigneMs = useRef(0);
  const absenceDeclaree = useRef(false);
  const declarationEnCours = useRef(false);
  const [relance, setRelance] = useState<EtatRelance | null>(null);
  const [messageQg, setMessageQg] = useState("");
  const [message, setMessage] = useState("");
  const [reponseEnCours, demarrerReponse] = useTransition();

  const declarerAbsence = useEffectEvent(() => {
    if (declarationEnCours.current) return;
    declarationEnCours.current = true;
    const signe = dernierSigneMs.current;
    startTransition(async () => {
      try {
        await signalerRelanceSansReponse();
        // L'explorateur a pu répondre pendant l'envoi : cette relance est close, la suivante sera signalée.
        if (dernierSigneMs.current === signe) absenceDeclaree.current = true;
        setMessageQg("Pas de réponse : le QG est alerté. Touche le bouton pour le rassurer.");
      } catch {
        setMessageQg(`QG pas encore prévenu (pas de réseau) : nouvel essai dans ${RAPPEL_RELANCE_MS / 1000} s.`);
      } finally {
        declarationEnCours.current = false;
      }
    });
  });

  const verifier = useEffectEvent(() => {
    const etat = evaluerRelance(dernierSigneMs.current, Date.now());
    if (etat.phase === "calme") {
      setRelance(null);
      return;
    }
    setRelance(etat);
    vibrer([...MOTIF_VIBRATION_ALERTE]);
    bipSiPret(contexte);
    if (absenceADeclarer(etat, absenceDeclaree.current)) declarerAbsence();
  });

  const noterSigne = useEffectEvent(() => {
    const maintenant = Date.now();
    if (signeLocalPrisEnCompte(dernierSigneMs.current, maintenant)) dernierSigneMs.current = maintenant;
    else if (relance === null) verifier();
  });

  useEffect(() => {
    if (!active) return;
    dernierSigneMs.current = Date.now();
    absenceDeclaree.current = false;
    function surVisibilite() {
      if (document.visibilityState === "visible") verifier();
    }
    function surGeste() {
      noterSigne();
    }
    function surMouvement(evenement: DeviceMotionEvent) {
      const intensite = intensiteMouvement(evenement.acceleration, evenement.accelerationIncludingGravity);
      if (intensite !== null && intensite >= SEUIL_MOUVEMENT) noterSigne();
    }
    const intervalle = setInterval(() => verifier(), RAPPEL_RELANCE_MS);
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

  function activer() {
    void debloquer();
    choixSurveillance.ecrire(true);
    setMessage("");
  }

  function arreter() {
    choixSurveillance.ecrire(false);
    fermer();
    setRelance(null);
  }

  function repondre() {
    dernierSigneMs.current = Date.now();
    absenceDeclaree.current = false;
    setRelance(null);
    setMessageQg("");
    vibrer(0);
    demarrerReponse(async () => {
      try {
        await signalerBienEtre();
        setMessage(`Réponse reçue par le QG à ${heure(Date.now())}.`);
      } catch {
        setMessage("Réponse non transmise au QG (pas de réseau) : touche « Je vais bien » dès que possible.");
      }
    });
  }

  if (!active) {
    return (
      <section aria-label="Surveillance active" className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">Surveillance active</h2>
        <button type="button" onClick={activer} className="w-full rounded border-4 px-4 py-8 text-3xl font-bold">
          Activer la surveillance active
        </button>
        <p>
          Sans mouvement ni toucher pendant {RELANCE_INACTIVITE_MIN} min, le téléphone te demandera « Tout va bien ? ».
        </p>
      </section>
    );
  }

  return (
    <section aria-label="Surveillance active" className="flex flex-col gap-3">
      <h2 className="text-xl font-bold">Surveillance active</h2>
      <p role="status" className="text-xl font-bold">
        {reponseEnCours ? "Envoi de ta réponse au QG…" : "Surveillance en marche."}
      </p>
      <p>
        Sans mouvement ni toucher pendant {RELANCE_INACTIVITE_MIN} min, le téléphone te demande « Tout va bien ? ». Sans
        réponse en {DELAI_REPONSE_MIN} min, le QG est alerté.
      </p>
      {[MESSAGES_VERROU[verrou], MESSAGES_SON[son], message]
        .filter((texte) => texte !== "")
        .map((texte) => (
          <p key={texte}>{texte}</p>
        ))}
      <button type="button" onClick={arreter} className="w-full rounded border-4 px-4 py-4 text-xl font-bold">
        Arrêter la surveillance
      </button>
      {relance && <FenetreRelance relance={relance} messageQg={messageQg} repondre={repondre} />}
    </section>
  );
}
