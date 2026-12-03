/** Chantier C4 : la batterie du téléphone tient-elle la sortie ? Fonctions pures, source de vérité. */
import { DUREE_MAX_HEURES, MARGE_SECURITE } from "./sortie";

/**
 * Consommation horaire par défaut, en fraction de batterie par heure, quand le téléphone ne donne pas
 * de temps de décharge fiable. Usage de sortie : GPS actif en continu (suivi de position) et écran
 * allumé par intermittence (consultation de la carte, des alertes). Un smartphone récent en navigation
 * GPS écran toujours allumé perd environ 15 à 20 % par heure ; écran éteint la plupart du temps, on
 * retient 12 % par heure, soit environ 8 h de la pleine charge à zéro. Valeur volontairement prudente :
 * la chaleur du désert accélère la décharge.
 */
export const CONSOMMATION_PAR_HEURE = 0.12;

/** Même marge que pour les autres équipements à batterie du paquetage : il faut tenir durée × marge. */
export const MARGE_BATTERIE = MARGE_SECURITE;

export type MesureBatterie = {
  /** Niveau de charge entre 0 et 1. */
  niveau: number;
  enCharge: boolean;
  /** Secondes avant décharge complète selon le navigateur (Infinity ou absent si inconnu). */
  dischargingTime?: number | null;
};

export type VerdictBatterie = "suffisant" | "juste" | "insuffisant";

export type EvaluationBatterie = {
  verdict: VerdictBatterie;
  /** Autonomie estimée avec la charge actuelle, en heures. */
  autonomieHeures: number;
  /** « telephone » si l'autonomie vient du temps de décharge donné par le téléphone. */
  source: "telephone" | "estimation";
  /** Heures à tenir : durée de sortie × marge de sécurité. */
  heuresAvecMarge: number;
  /** Niveau de charge (0 à 1) nécessaire au départ pour tenir avec la marge ; plus de 1 = impossible. */
  niveauRequis: number;
  conseil: string;
};

/**
 * Le temps de décharge du navigateur n'est fiable que fini, positif et hors charge : sur secteur ou
 * tant que le système n'a pas assez observé la décharge, les navigateurs renvoient Infinity ou 0.
 */
function dechargeFiable(mesure: MesureBatterie): number | null {
  const secondes = mesure.dischargingTime;
  if (mesure.enCharge || secondes === null || secondes === undefined) return null;
  return Number.isFinite(secondes) && secondes > 0 ? secondes / 3600 : null;
}

function conseiller(verdict: VerdictBatterie, niveauRequis: number, enCharge: boolean): string {
  if (verdict === "suffisant") return "Batterie suffisante pour la durée prévue.";
  if (niveauRequis > 1) return "Même chargé à 100 %, le téléphone ne tiendra pas : emporter une batterie externe.";
  // Arrondi au dixième avant l'entier supérieur : 0,45 × 100 ne doit pas donner 46 %.
  const cible = `${Math.ceil(Math.round(niveauRequis * 1000) / 10)} %`;
  if (enCharge) return `Laisser en charge jusqu'à au moins ${cible} avant de partir.`;
  return `Recharger avant de partir, au moins jusqu'à ${cible}, ou emporter une batterie externe.`;
}

/** Compare l'autonomie du téléphone à la durée de sortie ; null si les données sont hors bornes. */
export function evaluerBatterie(mesure: MesureBatterie, heures: number): EvaluationBatterie | null {
  const { niveau } = mesure;
  if (!Number.isFinite(niveau) || niveau < 0 || niveau > 1 || !Number.isFinite(heures) || heures <= 0) return null;
  const decharge = dechargeFiable(mesure);
  const autonomieHeures = decharge ?? niveau / CONSOMMATION_PAR_HEURE;
  // Consommation réellement observée par le téléphone quand il la donne, sinon la valeur par défaut.
  const consommation = decharge !== null && niveau > 0 ? niveau / decharge : CONSOMMATION_PAR_HEURE;
  const heuresAvecMarge = heures * MARGE_BATTERIE;
  const niveauRequis = heuresAvecMarge * consommation;
  let verdict: VerdictBatterie = "insuffisant";
  if (autonomieHeures >= heuresAvecMarge) verdict = "suffisant";
  else if (autonomieHeures >= heures) verdict = "juste";
  return {
    verdict,
    autonomieHeures,
    source: decharge === null ? "estimation" : "telephone",
    heuresAvecMarge,
    niveauRequis,
    conseil: conseiller(verdict, niveauRequis, mesure.enCharge),
  };
}

function nombreSaisi(saisie: string): number | null {
  const texte = saisie.trim().replace(",", ".");
  if (texte === "") return null;
  const n = Number(texte);
  return Number.isFinite(n) ? n : null;
}

/** Pourcentage saisi à la main (0 à 100) converti en niveau 0 à 1 ; null si invalide. */
export function lirePourcentage(saisie: string): number | null {
  const n = nombreSaisi(saisie);
  return n !== null && n >= 0 && n <= 100 ? n / 100 : null;
}

/** Durée de sortie saisie en heures ; null si invalide (mêmes bornes que le paquetage). */
export function lireDuree(saisie: string): number | null {
  const n = nombreSaisi(saisie);
  return n !== null && n > 0 && n <= DUREE_MAX_HEURES ? n : null;
}
