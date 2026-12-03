"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import {
  DUREE_BIP_S,
  FREQUENCE_BIP_HZ,
  MOTIF_VIBRATION_ALERTE,
  VOLUME_BIP,
  passeEnAlerte,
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

/** Crée l'AudioContext au besoin et le relance ; vrai quand le son peut jouer. */
async function debloquerAudio(contexte: RefObject<AudioContext | null>): Promise<boolean> {
  const Classe = globalThis.AudioContext ?? (globalThis as GlobalAudio).webkitAudioContext;
  if (!Classe) return false;
  contexte.current ??= new Classe();
  await contexte.current.resume();
  return true;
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
  if (son === "bloque") return "Alertes sonores activées : touche l'écran une fois pour que le navigateur autorise le son.";
  return "Alertes sonores activées : un bip retentit quand le QG passe en ALERTE.";
}

/** Prévient le QG d'un bip et d'une vibration quand l'explorateur passe en ALERTE. */
export function AlerteSonore({ statut }: Readonly<{ statut: Statut }>) {
  const actif = useSyncExternalStore(sAbonner, lireChoix, () => false);
  const [son, setSon] = useState<EtatSon>("bloque");
  const contexte = useRef<AudioContext | null>(null);
  const bip = useRef<OscillatorNode | null>(null);
  const statutPrecedent = useRef<Statut | null>(null);

  useEffect(() => {
    const precedent = statutPrecedent.current;
    statutPrecedent.current = statut;
    if (!passeEnAlerte(precedent, statut)) return;
    vibrer([...MOTIF_VIBRATION_ALERTE]);
    if (!actif) return;
    void debloquerAudio(contexte).then((pret) => {
      if (pret && contexte.current) bip.current = jouerBip(contexte.current);
    });
  }, [statut, actif]);

  // Choix retrouvé après un rechargement : le navigateur n'autorise le son qu'après un geste sur la page.
  useEffect(() => {
    if (!actif || son !== "bloque") return;
    function surGeste() {
      void debloquerAudio(contexte).then((pret) => setSon(pret ? "pret" : "impossible"));
    }
    document.addEventListener("pointerdown", surGeste, { once: true });
    document.addEventListener("keydown", surGeste, { once: true });
    return () => {
      document.removeEventListener("pointerdown", surGeste);
      document.removeEventListener("keydown", surGeste);
    };
  }, [actif, son]);

  async function activer() {
    ecrireChoix(true);
    const pret = await debloquerAudio(contexte);
    setSon(pret ? "pret" : "impossible");
    if (pret && contexte.current) bip.current = jouerBip(contexte.current);
  }

  function couper() {
    bip.current?.stop();
    bip.current = null;
    vibrer(0);
    void contexte.current?.close();
    contexte.current = null;
    setSon("bloque");
    ecrireChoix(false);
  }

  return (
    <div className="flex flex-col gap-2">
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
