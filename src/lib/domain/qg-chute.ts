/**
 * Chantier C5 : détection de chute par l'accéléromètre du téléphone (DeviceMotion, accelerationIncludingGravity).
 * Heuristique à seuils, classique : chute libre (le téléphone « pèse » presque rien), choc à l'impact, puis immobilité.
 * Des faux positifs restent possibles (téléphone lâché sur le sol) : l'explorateur a DELAI_CONFIRMATION_CHUTE_S pour
 * répondre « Je vais bien » avant que le QG ne soit alerté.
 */
import { GRAVITE } from "./qg";

/** Un relevé : t en ms, g = |accelerationIncludingGravity| / GRAVITE (1 = téléphone au repos). */
export type EchantillonG = { t: number; g: number };

/** Chute libre : sous 0,5 g pendant au moins 80 ms (une chute de 3 cm dure déjà 80 ms). */
export const SEUIL_CHUTE_LIBRE_G = 0.5;
export const DUREE_CHUTE_LIBRE_MIN_MS = 80;
/** Choc à l'impact : au-delà de 2,5 g, dans la seconde qui suit la chute libre. */
export const SEUIL_CHOC_G = 2.5;
export const FENETRE_CHOC_MS = 1000;
/** Immobilité : à moins de 0,15 g de la gravité pendant 2 s, commencée dans la seconde qui suit le choc (rebonds). */
export const TOLERANCE_IMMOBILE_G = 0.15;
export const DUREE_IMMOBILITE_MS = 2000;
/** Relevés gardés pour l'analyse : la séquence complète tient en moins de 4,5 s. */
export const FENETRE_ANALYSE_MS = 6000;
/** Temps laissé à l'explorateur pour dire « Je vais bien » avant l'alerte au QG. */
export const DELAI_CONFIRMATION_CHUTE_S = 30;

type Vecteur = { x: number | null; y: number | null; z: number | null } | null | undefined;

/** Norme d'un relevé en g ; null si le capteur ne la donne pas (détection alors indisponible). */
export function normeG(v: Vecteur): number | null {
  if (v?.x == null || v.y == null || v.z == null) return null;
  return Math.hypot(v.x, v.y, v.z) / GRAVITE;
}

/** Fin (ms) des chutes libres assez longues, dans l'ordre. */
function finsDeChuteLibre(e: readonly EchantillonG[]): number[] {
  const fins: number[] = [];
  let debut: number | null = null;
  let dernier = 0;
  for (const { t, g } of e) {
    if (g < SEUIL_CHUTE_LIBRE_G) {
      debut ??= t;
      dernier = t;
      continue;
    }
    if (debut !== null && dernier - debut >= DUREE_CHUTE_LIBRE_MIN_MS) fins.push(dernier);
    debut = null;
  }
  return fins;
}

function choc(e: readonly EchantillonG[], finChuteMs: number): number | null {
  const trouve = e.find(({ t, g }) => t > finChuteMs && t - finChuteMs <= FENETRE_CHOC_MS && g > SEUIL_CHOC_G);
  return trouve?.t ?? null;
}

function immobile(g: number): boolean {
  return Math.abs(g - 1) < TOLERANCE_IMMOBILE_G;
}

/** Une immobilité d'au moins DUREE_IMMOBILITE_MS commence dans la seconde qui suit le choc. */
function immobiliteApres(e: readonly EchantillonG[], chocMs: number): boolean {
  let debut: number | null = null;
  for (const { t, g } of e) {
    if (t <= chocMs) continue;
    if (!immobile(g)) {
      debut = null;
      continue;
    }
    if (debut === null) {
      if (t - chocMs > FENETRE_CHOC_MS) return false;
      debut = t;
    }
    if (t - debut >= DUREE_IMMOBILITE_MS) return true;
  }
  return false;
}

/** Chute libre, puis choc dans la seconde, puis immobilité de 2 s : chute. `instantChocMs` : l'heure de l'impact. */
export function detecterChute(echantillons: readonly EchantillonG[]): { chute: boolean; instantChocMs: number | null } {
  for (const fin of finsDeChuteLibre(echantillons)) {
    const instant = choc(echantillons, fin);
    if (instant !== null && immobiliteApres(echantillons, instant)) return { chute: true, instantChocMs: instant };
  }
  return { chute: false, instantChocMs: null };
}
