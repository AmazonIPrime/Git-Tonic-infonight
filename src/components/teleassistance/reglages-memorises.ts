import { creerChoixMemorise, useChoixMemorise } from "@/app/qg/choix-memorise";
import type { EtatSon } from "@/app/qg/audio";
import { creerMagasinLocal, estObjet, useMagasin } from "./magasin";

/** Télé-assistance en marche sur ce téléphone : battement, file d'envoi, détection de chute, relance. */
export const CLE_TELEASSISTANCE = "qg-teleassistance-active";
/** Relance « Tout va bien ? » (clé existante de la surveillance active), seulement télé-assistance active. */
export const CLE_SURVEILLANCE = "qg-surveillance-active";
/** Pause « Je suis au camp » demandée sur ce téléphone, avec sa fin. */
export const CLE_PAUSE = "qg-pause";

export const choixTeleassistance = creerChoixMemorise(CLE_TELEASSISTANCE);
export const choixRelance = creerChoixMemorise(CLE_SURVEILLANCE);

/**
 * Active seulement par l'interrupteur de « Ce téléphone ». L'ancienne surveillance active ne suffit pas : son bouton
 * était sur l'écran du QG, et ce poste enverrait sa propre position comme celle de l'explorateur.
 */
export function useTeleassistanceActive(): boolean {
  return useChoixMemorise(choixTeleassistance);
}

export function useRelanceActive(): boolean {
  return useChoixMemorise(choixRelance);
}

/** Un seul geste allume tout (télé-assistance et relance), un seul l'éteint. */
export function ecrireTeleassistance(active: boolean) {
  choixTeleassistance.ecrire(active);
  choixRelance.ecrire(active);
}

export type PauseLocale = { id: string; depuis: string; jusqua: string };

function analyserPause(brut: unknown): PauseLocale | null {
  if (!estObjet(brut)) return null;
  const { id, depuis, jusqua } = brut;
  if (typeof id !== "string" || typeof depuis !== "string" || typeof jusqua !== "string") return null;
  return Number.isFinite(Date.parse(jusqua)) ? { id, depuis, jusqua } : null;
}

export const magasinPause = creerMagasinLocal<PauseLocale | null>(CLE_PAUSE, analyserPause, null);

export function usePause(): PauseLocale | null {
  return useMagasin(magasinPause);
}

/**
 * Déblocage du son du composant global : le navigateur n'autorise le son que pendant un geste, et ce geste a lieu sur
 * la page « Ce téléphone ». Le composant global y inscrit sa fonction ; la page l'appelle dans le geste.
 */
let deblocageSon: (() => Promise<EtatSon>) | null = null;

export function inscrireDeblocageSon(debloquer: (() => Promise<EtatSon>) | null) {
  deblocageSon = debloquer;
}

export function debloquerSonGlobal(): Promise<EtatSon> {
  return deblocageSon ? deblocageSon() : Promise.resolve("impossible");
}
