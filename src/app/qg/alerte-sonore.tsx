"use client";

import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import {
  DUREE_BIP_S,
  FREQUENCE_BIP_HZ,
  MOTIF_VIBRATION_ALERTE,
  RAPPEL_ALERTE_MS,
  VOLUME_BIP,
  planifierSonnerie,
  type Statut,
} from "@/lib/domain/qg";

/** Choix mémorisé sur ce téléphone : « oui » si le QG a activé les alertes sonores. */
export const CLE_ALERTES_SONORES = "qg-alertes-sonores";

/** Safari ancien ne connaît que le nom préfixé. */
type GlobalAudio = typeof globalThis & { webkitAudioContext?: typeof AudioContext };
/** bloque : le navigateur attend un geste ; pret : le son peut jouer ; impossible : pas de Web Audio. */
type EtatSon = "bloque" | "pret" | "impossible";

const abonnes = new Set<() => void>();
/** Repli quand le stockage est refusé (navigation privée) : le choix vaut pour cette page seulement. */
let choixEnMemoire = false;

function sAbonner(rappel: () => void) {
  abonnes.add(rappel);
  globalThis.addEventListener("storage", rappel);
  return () => {
    abonnes.delete(rappel);
    globalThis.removeEventListener("storage", rappel);
  };
}

function lireChoix(): boolean {
  try {
    return localStorage.getItem(CLE_ALERTES_SONORES) === "oui";
  } catch {
    return choixEnMemoire;
  }
}

function ecrireChoix(actif: boolean) {
  try {
    if (actif) localStorage.setItem(CLE_ALERTES_SONORES, "oui");
    else localStorage.removeItem(CLE_ALERTES_SONORES);
  } catch {
    choixEnMemoire = actif;
  }
  for (const rappel of abonnes) rappel();
}

function etatContexte(audio: AudioContext): EtatSon {
  return audio.state === "running" ? "pret" : "bloque";
}

/**
 * Crée l'AudioContext au besoin, suit son état (iOS le suspend quand l'écran se verrouille ou que l'appli passe
 * en arrière-plan) et le relance. Le navigateur ne l'autorise que pendant un geste de l'utilisateur.
 */
async function debloquerAudio(contexte: RefObject<AudioContext | null>, surEtat: (son: EtatSon) => void): Promise<EtatSon> {
  const Classe = globalThis.AudioContext ?? (globalThis as GlobalAudio).webkitAudioContext;
  if (!Classe) return "impossible";
  try {
    let audio = contexte.current;
    if (!audio) {
      const nouveau = new Classe();
      nouveau.onstatechange = () => surEtat(etatContexte(nouveau));
      contexte.current = audio = nouveau;
    }
    await audio.resume();
    return etatContexte(audio);
  } catch {
    return "bloque";
  }
}

function fermerAudio(contexte: RefObject<AudioContext | null>) {
  const audio = contexte.current;
  contexte.current = null;
  if (!audio) return;
  audio.onstatechange = null;
  audio.close().catch(() => undefined);
}

/** Bip court généré par un oscillateur : aucun fichier son à charger. */
function jouerBip(contexte: AudioContext): OscillatorNode {
  const oscillateur = contexte.createOscillator();
  const volume = contexte.createGain();
  oscillateur.type = "square";
  oscillateur.frequency.value = FREQUENCE_BIP_HZ;
  volume.gain.value = VOLUME_BIP;
  oscillateur.connect(volume).connect(contexte.destination);
  oscillateur.start(contexte.currentTime);
  oscillateur.stop(contexte.currentTime + DUREE_BIP_S);
  return oscillateur;
}

function vibrer(motif: number | number[]) {
  if ("vibrate" in navigator) navigator.vibrate(motif);
}

function messageSon(actif: boolean, son: EtatSon): string {
  if (!actif) return "Alertes sonores désactivées.";
  if (son === "impossible") return "Ce navigateur ne sait pas jouer de son : seule la vibration préviendra.";
  if (son === "bloque") {
    return "Alertes sonores activées, mais le navigateur attend un geste : touche l'écran une fois, sinon le téléphone ne pourra ni sonner ni vibrer.";
  }
  return `Alertes sonores activées : un bip retentit quand le QG passe en ALERTE, puis toutes les ${RAPPEL_ALERTE_MS / 1000} s jusqu'à « Alerte vue ».`;
}

/** Prévient le QG d'un bip et d'une vibration quand l'explorateur passe en ALERTE, et le rappelle jusqu'à « Alerte vue ». */
export function AlerteSonore({ statut }: Readonly<{ statut: Statut }>) {
  const actif = useSyncExternalStore(sAbonner, lireChoix, () => false);
  const [son, setSon] = useState<EtatSon>("bloque");
  const contexte = useRef<AudioContext | null>(null);
  const bip = useRef<OscillatorNode | null>(null);
  const statutPrecedent = useRef<Statut | null>(null);
  const [vue, setVue] = useState(false);
  const [statutAffiche, setStatutAffiche] = useState(statut);

  // « Alerte vue » ne vaut que pour l'alerte en cours : tout changement de statut l'efface.
  if (statut !== statutAffiche) {
    setStatutAffiche(statut);
    setVue(false);
  }

  const sonner = useEffectEvent(() => {
    vibrer([...MOTIF_VIBRATION_ALERTE]);
    // Hors d'un geste, on ne crée ni ne relance l'AudioContext : seul un contexte déjà autorisé peut sonner.
    const audio = contexte.current;
    if (actif && audio?.state === "running") bip.current = jouerBip(audio);
  });

  useEffect(() => {
    const precedent = statutPrecedent.current;
    statutPrecedent.current = statut;
    const plan = planifierSonnerie(precedent, statut, vue);
    if (plan.immediate) sonner();
    if (plan.rappelMs === null) return;
    const rappel = setInterval(() => sonner(), plan.rappelMs);
    return () => clearInterval(rappel);
  }, [statut, vue]);

  // Son bloqué (rechargement, écran verrouillé) : on retente à chaque geste qui autorise l'audio sur téléphone
  // (click, keydown ; pas pointerdown), et on n'arrête d'écouter qu'une fois le son débloqué.
  useEffect(() => {
    if (!actif || son !== "bloque") return;
    function surGeste() {
      void debloquerAudio(contexte, setSon).then(setSon);
    }
    document.addEventListener("click", surGeste);
    document.addEventListener("keydown", surGeste);
    return () => {
      document.removeEventListener("click", surGeste);
      document.removeEventListener("keydown", surGeste);
    };
  }, [actif, son]);

  useEffect(() => () => fermerAudio(contexte), []);

  async function activer() {
    const etat = debloquerAudio(contexte, setSon);
    ecrireChoix(true);
    const nouveau = await etat;
    setSon(nouveau);
    if (nouveau === "pret" && contexte.current) bip.current = jouerBip(contexte.current);
  }

  function arreterSonnerie() {
    bip.current?.stop();
    bip.current = null;
    vibrer(0);
  }

  function marquerVue() {
    setVue(true);
    arreterSonnerie();
  }

  function couper() {
    arreterSonnerie();
    fermerAudio(contexte);
    setSon("bloque");
    ecrireChoix(false);
  }

  return (
    <div className="flex flex-col gap-2">
      {statut === "alerte" && !vue && (
        <button type="button" onClick={marquerVue} className="w-full rounded border-4 border-red-600 px-4 py-8 text-3xl font-bold">
          Alerte vue
        </button>
      )}
      <p role="status">{messageSon(actif, son)}</p>
      {actif ? (
        <button type="button" onClick={couper} className="w-full rounded border-4 px-4 py-4 text-xl font-bold">
          Couper le son
        </button>
      ) : (
        <button type="button" onClick={activer} className="w-full rounded border-4 px-4 py-4 text-xl font-bold">
          Activer les alertes sonores
        </button>
      )}
    </div>
  );
}
