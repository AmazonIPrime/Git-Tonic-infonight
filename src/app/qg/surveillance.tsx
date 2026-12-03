"use client";

import { startTransition, useEffect, useEffectEvent, useRef, useState, useTransition } from "react";
import { usePathname } from "next/navigation";
import {
  DELAI_REPONSE_MIN,
  MOTIF_VIBRATION_ALERTE,
  RAPPEL_RELANCE_MS,
  RELANCE_INACTIVITE_MIN,
  SEUIL_MOUVEMENT,
  avancerRelance,
  formaterHorodatage,
  intensiteMouvement,
  relanceDue,
  suiviDepuis,
  type EtatRelance,
  type SuiviRelance,
} from "@/lib/domain/qg";
import { signalerBienEtre, signalerRelanceSansReponse } from "./actions";
import { bipSiPret, useAudioDebloque, vibrer, type EtatSon } from "./audio";
import { creerChoixMemorise, useChoixMemorise } from "./choix-memorise";
import { composerMessageUrgence, lienSms, type ContactUrgence, type PositionAlerte } from "./contacts-urgence";
import { GestionContactsUrgence, useContactsUrgencePourAlerte } from "./gestion-contacts-urgence";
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

const MESSAGES_SON: Record<Exclude<EtatSon, "bloque">, string> = {
  pret: "",
  impossible: "Ce navigateur ne sait pas jouer de son : seule la vibration te relancera.",
};

/** Après un rechargement, le navigateur attend un geste avant de laisser sonner et vibrer : on le demande en grand. */
const REARMER = "Touche l'écran pour réarmer le son et la vibration de la surveillance";
/** La surveillance vit dans le layout : elle continue sur toutes les pages, pas seulement le QG. */
const PARTOUT = "La surveillance te suit sur toutes les pages de l'appli, même hors du QG.";

const heure = (ms: number) => formaterHorodatage(new Date(ms), { jour: false });

/** Relance affichée : son état, et le dernier signe de vie local qu'elle rappelle. */
type RelanceAffichee = { etat: EtatRelance; dernierSigneMs: number };

function detailRelance(etat: EtatRelance, messageQg: string): string {
  if (etat.limiteReponseMs === null) return "Réponds dès que tu vois ce message.";
  if (etat.phase === "relance") return `Sans réponse avant ${heure(etat.limiteReponseMs)}, le QG sera alerté.`;
  return messageQg || "Pas de réponse : alerte en cours d'envoi au QG…";
}

function FenetreRelance({
  relance,
  messageQg,
  repondre,
  contacts,
  position,
}: Readonly<{
  relance: RelanceAffichee;
  messageQg: string;
  repondre: () => void;
  contacts: ContactUrgence[];
  position: PositionAlerte | null;
}>) {
  const messageUrgence = composerMessageUrgence(relance.dernierSigneMs, position);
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
      <p className="text-xl">Aucun mouvement ni toucher depuis {heure(relance.dernierSigneMs)}.</p>
      <button
        type="button"
        onClick={repondre}
        className="w-full rounded border-8 border-white bg-white px-4 py-16 text-4xl font-bold text-red-700"
      >
        Oui, je vais bien
      </button>
      {contacts.length > 0 && (
        <div className="flex w-full flex-col gap-3">
          <p className="text-xl font-bold">Besoin d&apos;aide ou pas de réseau ? Préviens :</p>
          {contacts.map((contact) => (
            <a
              key={`${contact.nom}-${contact.telephone}`}
              href={lienSms(contact, messageUrgence)}
              className="rounded border-4 border-white px-4 py-6 text-2xl font-bold"
            >
              SMS à {contact.nom}
            </a>
          ))}
        </div>
      )}
      <p id="detail-relance" className="text-xl font-bold">
        {detailRelance(relance.etat, messageQg)}
      </p>
    </div>
  );
}

function estVisible(): boolean {
  return document.visibilityState === "visible";
}

/**
 * Surveillance active, sur le téléphone de l'explorateur : sans signe de vie local (mouvement, toucher, check-in,
 * test) depuis RELANCE_INACTIVITE_MIN, demande « Tout va bien ? » en plein écran, vibre et bipe toutes les
 * RAPPEL_RELANCE_MS. Sans réponse DELAI_REPONSE_MIN après l'avoir vue, prévient le QG. Tout se recalcule depuis les
 * horodatages (avancerRelance) : minuteurs ralentis en arrière-plan ou écran verrouillé, on rattrape au retour
 * (visibilitychange), qui affiche la relance et relance le délai de réponse au lieu d'alerter le QG.
 */
export function Surveillance() {
  const surPageQg = usePathname() === "/qg";
  const active = useChoixMemorise(choixSurveillance);
  const contacts = useContactsUrgencePourAlerte();
  const { son, contexte, debloquer, fermer } = useAudioDebloque(active);
  const verrou = useVerrouEcran(active);
  const suivi = useRef<SuiviRelance>(suiviDepuis(0));
  const declarationEnCours = useRef(false);
  const positionDemandee = useRef(false);
  const [position, setPosition] = useState<PositionAlerte | null>(null);
  const [relance, setRelance] = useState<RelanceAffichee | null>(null);
  const [messageQg, setMessageQg] = useState("");
  const [message, setMessage] = useState("");
  const [reponseEnCours, demarrerReponse] = useTransition();

  const declarerAbsence = useEffectEvent(() => {
    if (declarationEnCours.current) return;
    declarationEnCours.current = true;
    const signe = suivi.current.dernierSigneMs;
    startTransition(async () => {
      try {
        await signalerRelanceSansReponse();
        // L'explorateur a pu répondre pendant l'envoi : cette relance est close, la suivante sera signalée.
        if (suivi.current.dernierSigneMs === signe) suivi.current = { ...suivi.current, declaree: true };
        setMessageQg("Pas de réponse : le QG est alerté. Touche le bouton pour le rassurer.");
      } catch {
        setMessageQg(`QG pas encore prévenu (pas de réseau) : nouvel essai dans ${RAPPEL_RELANCE_MS / 1000} s.`);
      } finally {
        declarationEnCours.current = false;
      }
    });
  });

  // La position sert au SMS d'urgence : on la demande une fois par relance, au mieux, sans bloquer l'alerte.
  const demanderPosition = useEffectEvent(() => {
    if (positionDemandee.current) return;
    positionDemandee.current = true;
    navigator.geolocation?.getCurrentPosition(
      ({ coords }) => setPosition({ latitude: coords.latitude, longitude: coords.longitude }),
      () => undefined,
      { timeout: 15_000, maximumAge: 60_000 },
    );
  });

  const verifier = useEffectEvent((retourVisible: boolean) => {
    const pas = avancerRelance(suivi.current, { maintenantMs: Date.now(), visible: estVisible(), retourVisible });
    suivi.current = pas.suivi;
    if (pas.etat.phase === "calme") {
      setRelance(null);
      return;
    }
    setRelance({ etat: pas.etat, dernierSigneMs: pas.suivi.dernierSigneMs });
    demanderPosition();
    vibrer([...MOTIF_VIBRATION_ALERTE]);
    bipSiPret(contexte);
    if (pas.etat.declarer) declarerAbsence();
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
    suivi.current = suiviDepuis(Date.now());
    positionDemandee.current = false;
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
    if (!surPageQg) return null;
    return (
      <section aria-label="Surveillance active" className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">Surveillance active</h2>
        <button type="button" onClick={activer} className="w-full rounded border-4 px-4 py-8 text-3xl font-bold">
          Activer la surveillance active
        </button>
        <p>
          Sans mouvement ni toucher pendant {RELANCE_INACTIVITE_MIN} min, le téléphone te demandera « Tout va bien ? ».
        </p>
        <p className="font-bold">{PARTOUT}</p>
        <GestionContactsUrgence />
      </section>
    );
  }

  // Hors du QG, seule l'alerte plein écran existe : pas de commande, la surveillance reste active partout.
  if (!surPageQg) {
    return relance ? (
      <FenetreRelance relance={relance} messageQg={messageQg} repondre={repondre} contacts={contacts} position={position} />
    ) : null;
  }

  return (
    <section aria-label="Surveillance active" className="flex flex-col gap-3">
      <h2 className="text-xl font-bold">Surveillance active</h2>
      {son === "bloque" && (
        <p role="alert" className="rounded border-4 border-red-600 p-4 text-2xl font-bold">
          {REARMER}
        </p>
      )}
      <p role="status" className="text-xl font-bold">
        {reponseEnCours ? "Envoi de ta réponse au QG…" : "Surveillance en marche."}
      </p>
      <p>
        Sans mouvement ni toucher pendant {RELANCE_INACTIVITE_MIN} min, le téléphone te demande « Tout va bien ? ». Sans
        réponse en {DELAI_REPONSE_MIN} min, le QG est alerté.
      </p>
      <p className="font-bold">{PARTOUT}</p>
      {[MESSAGES_VERROU[verrou], son === "bloque" ? "" : MESSAGES_SON[son], message]
        .filter((texte) => texte !== "")
        .map((texte) => (
          <p key={texte}>{texte}</p>
        ))}
      <button type="button" onClick={arreter} className="w-full rounded border-4 px-4 py-4 text-xl font-bold">
        Arrêter la surveillance
      </button>
      {relance && (
        <FenetreRelance relance={relance} messageQg={messageQg} repondre={repondre} contacts={contacts} position={position} />
      )}
      <GestionContactsUrgence />
    </section>
  );
}
