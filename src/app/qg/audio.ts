import { useEffect, useRef, useState, type RefObject } from "react";
import { DUREE_BIP_S, FREQUENCE_BIP_HZ, VOLUME_BIP } from "@/lib/domain/qg";

/** Safari ancien ne connaît que le nom préfixé. */
type GlobalAudio = typeof globalThis & { webkitAudioContext?: typeof AudioContext };
/** bloque : le navigateur attend un geste ; pret : le son peut jouer ; impossible : pas de Web Audio. */
export type EtatSon = "bloque" | "pret" | "impossible";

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
export function jouerBip(contexte: AudioContext): OscillatorNode {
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

/** Bip seulement si le son est déjà autorisé : hors d'un geste, on ne crée ni ne relance l'AudioContext. */
export function bipSiPret(contexte: RefObject<AudioContext | null>): OscillatorNode | null {
  const audio = contexte.current;
  return audio?.state === "running" ? jouerBip(audio) : null;
}

export function vibrer(motif: number | number[]) {
  if ("vibrate" in navigator) navigator.vibrate(motif);
}

/**
 * Son à débloquer tant que `actif` : `debloquer` à appeler pendant un geste (bouton d'activation). Son bloqué
 * (rechargement, écran verrouillé) : on retente à chaque geste qui autorise l'audio sur téléphone (click, keydown ;
 * pas pointerdown), et on n'arrête d'écouter qu'une fois le son débloqué. L'AudioContext est fermé en quittant la page.
 */
export function useAudioDebloque(actif: boolean) {
  const [son, setSon] = useState<EtatSon>("bloque");
  const contexte = useRef<AudioContext | null>(null);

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

  async function debloquer(): Promise<EtatSon> {
    const nouveau = await debloquerAudio(contexte, setSon);
    setSon(nouveau);
    return nouveau;
  }

  function fermer() {
    fermerAudio(contexte);
    setSon("bloque");
  }

  return { son, contexte, debloquer, fermer };
}
