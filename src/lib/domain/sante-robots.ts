/**
 * Chantier C2 : alertes des robots CH2019 (capteurs autour du camp) et QrX16 (mule 4x4 qui suit l'explorateur).
 * Seule source réelle : ce que l'explorateur lit sur l'écran ou la radio du robot et reporte ici. Aucun flux simulé.
 * Fonctions pures : la lecture de la base est dans src/lib/data/sante-robots.ts.
 */

import { dateLisible } from "./sante";

export const ROBOTS = ["CH2019", "QrX16"] as const;
export type Robot = (typeof ROBOTS)[number];

export const TYPES_CH2019 = ["serpent", "intrusion_animal", "autre"] as const;
export type TypeCH2019 = (typeof TYPES_CH2019)[number];
export const LIBELLES_TYPES: Record<TypeCH2019, string> = {
  serpent: "serpent",
  intrusion_animal: "intrusion animal",
  autre: "autre",
};

export const ETATS_QRX16 = ["operationnel", "batterie_faible", "panne", "retour_camp"] as const;
export type EtatQrX16 = (typeof ETATS_QRX16)[number];
export const LIBELLES_ETATS: Record<EtatQrX16, string> = {
  operationnel: "opérationnel",
  batterie_faible: "batterie faible",
  panne: "panne",
  retour_camp: "retour au camp en cours",
};

export const GRAVITES = ["faible", "moyenne", "haute"] as const;
export type Gravite = (typeof GRAVITES)[number];

/** Gravité d'un état de QrX16. « Opérationnel » n'est pas une alerte. */
const GRAVITE_ETAT: Record<EtatQrX16, Gravite | null> = {
  operationnel: null,
  batterie_faible: "moyenne",
  panne: "haute",
  retour_camp: "faible",
};

/**
 * Une alerte serpent non traitée depuis plus de 3 h est marquée « ancienne, à vérifier » :
 * le serpent a pu partir ou se cacher près du camp. Elle reste affichée tant qu'elle n'est pas traitée.
 */
export const SERPENT_A_VERIFIER_HEURES = 3;

export const BORNES_ROBOTS = {
  zoneCaracteres: 60,
  remarqueCaracteres: 200,
  batterie: { min: 0, max: 100 },
};

/** « traite » : acquittée par l'explorateur ; « remplace » : état de QrX16 remplacé par un état plus récent. */
export type Motif = "traite" | "remplace";

type Commun = { remarque: string };
export type SignalementCH2019 = Commun & { robot: "CH2019"; type: TypeCH2019; zone: string; gravite: Gravite };
export type SignalementQrX16 = Commun & { robot: "QrX16"; etat: EtatQrX16; batterie: number | null };
export type SignalementRobot = SignalementCH2019 | SignalementQrX16;
/** Signalement enregistré : horodatage serveur, et clôture (heure et motif) quand il passe dans l'historique. */
export type SignalementRobotDate = SignalementRobot & { id: number; signale: string; cloture: string | null; motif: Motif | null };

export type AlerteRobot = {
  id: number;
  robot: Robot;
  signale: string;
  titre: string;
  gravite: Gravite;
  /** Serpent ou panne : affichée en rouge. */
  rouge: boolean;
  /** Serpent non traité depuis plus de SERPENT_A_VERIFIER_HEURES. */
  ancienne: boolean;
};

/** Champs bruts du formulaire (FormData.get) : rien n'est garanti. */
export type SaisieRobot = Record<"robot" | "type" | "zone" | "gravite" | "etat" | "batterie" | "remarque", unknown>;

function parmi<T extends string>(valeur: unknown, valeurs: readonly T[]): T | null {
  return valeurs.find((v) => v === valeur) ?? null;
}

/** Texte nettoyé ; null s'il est trop long, ou vide alors qu'il est obligatoire. */
function texte(valeur: unknown, max: number, obligatoire: boolean): string | null {
  if (valeur !== null && typeof valeur !== "string") return null;
  const t = (valeur ?? "").trim();
  return t.length > max || (obligatoire && t === "") ? null : t;
}

/** Niveau de batterie facultatif en % entier : null s'il est vide, undefined s'il est invalide. */
function batterie(valeur: unknown): number | null | undefined {
  if (valeur === null || valeur === "") return null;
  if (typeof valeur !== "string" || !/^\d{1,3}$/.test(valeur.trim())) return undefined;
  const n = Number(valeur);
  return n <= BORNES_ROBOTS.batterie.max ? n : undefined;
}

function validerCH2019(saisie: SaisieRobot, remarque: string): SignalementCH2019 | null {
  const type = parmi(saisie.type, TYPES_CH2019);
  const zone = texte(saisie.zone, BORNES_ROBOTS.zoneCaracteres, true);
  const gravite = parmi(saisie.gravite, GRAVITES);
  return type && zone && gravite ? { robot: "CH2019", type, zone, gravite, remarque } : null;
}

function validerQrX16(saisie: SaisieRobot, remarque: string): SignalementQrX16 | null {
  const etat = parmi(saisie.etat, ETATS_QRX16);
  const niveau = batterie(saisie.batterie);
  return etat && niveau !== undefined ? { robot: "QrX16", etat, batterie: niveau, remarque } : null;
}

/** Valide un signalement saisi par l'explorateur ; null si un champ est absent, inconnu ou hors bornes. */
export function validerSignalement(saisie: SaisieRobot): SignalementRobot | null {
  const remarque = texte(saisie.remarque, BORNES_ROBOTS.remarqueCaracteres, false);
  if (remarque === null) return null;
  if (saisie.robot === "CH2019") return validerCH2019(saisie, remarque);
  if (saisie.robot === "QrX16") return validerQrX16(saisie, remarque);
  return null;
}

/** Identifiant d'une alerte à acquitter, lu dans le formulaire ; null s'il n'est pas un entier positif. */
export function lireIdentifiant(valeur: unknown): number | null {
  return typeof valeur === "string" && /^[1-9]\d{0,15}$/.test(valeur) ? Number(valeur) : null;
}

/** Gravité minimale d'une alerte serpent, quelle que soit la gravité saisie. */
export const GRAVITE_MINIMALE_SERPENT: Gravite = "moyenne";

function graviteCH2019(s: SignalementCH2019): Gravite {
  const rang = Math.max(GRAVITES.indexOf(s.gravite), s.type === "serpent" ? GRAVITES.indexOf(GRAVITE_MINIMALE_SERPENT) : 0);
  return GRAVITES[rang];
}

/**
 * Gravité d'un signalement ; null s'il ne s'agit pas d'une alerte (QrX16 opérationnel).
 * Un serpent vaut au moins GRAVITE_MINIMALE_SERPENT, même saisi en gravité « faible ».
 */
export function graviteDe(s: SignalementRobot): Gravite | null {
  return s.robot === "CH2019" ? graviteCH2019(s) : GRAVITE_ETAT[s.etat];
}

/** Serpent ou panne : à afficher en rouge. */
export function estRouge(s: SignalementRobot): boolean {
  return s.robot === "CH2019" ? s.type === "serpent" : s.etat === "panne";
}

/**
 * Phrase lisible : « CH2019 : serpent, nord-est, gravité haute » ou « QrX16 : panne, batterie 12 % ».
 * La gravité affichée est celle qui sert au tri (minimum appliqué au serpent).
 */
export function decrire(s: SignalementRobot): string {
  const details =
    s.robot === "CH2019"
      ? [LIBELLES_TYPES[s.type], s.zone, `gravité ${graviteCH2019(s)}`]
      : [LIBELLES_ETATS[s.etat], s.batterie === null ? "" : `batterie ${s.batterie} %`];
  return `${s.robot} : ${[...details, s.remarque].filter((d) => d !== "").join(", ")}`;
}

/** Fin d'un signalement passé dans l'historique. */
export function decrireCloture(s: SignalementRobotDate): string {
  if (s.cloture === null) return "en cours";
  const quand = dateLisible(s.cloture);
  return s.motif === "remplace" ? `remplacé par un état plus récent le ${quand}` : `traité le ${quand}`;
}

function estAncienne(s: SignalementRobot & { signale: string }, maintenant: Date): boolean {
  const heures = (maintenant.getTime() - Date.parse(s.signale)) / 3_600_000;
  return s.robot === "CH2019" && s.type === "serpent" && heures > SERPENT_A_VERIFIER_HEURES;
}

/** Serpent et panne (rouges) d'abord, puis la plus grave, puis la plus récente. */
export function trierParGravite<T extends Pick<AlerteRobot, "gravite" | "rouge" | "signale" | "id">>(alertes: readonly T[]): T[] {
  return alertes.toSorted(
    (a, b) =>
      Number(b.rouge) - Number(a.rouge) ||
      GRAVITES.indexOf(b.gravite) - GRAVITES.indexOf(a.gravite) ||
      b.signale.localeCompare(a.signale) ||
      b.id - a.id,
  );
}

/** Alertes actives (non clôturées, hors QrX16 opérationnel), triées par gravité. */
export function alertesActives(signalements: readonly SignalementRobotDate[], maintenant: Date): AlerteRobot[] {
  const alertes: AlerteRobot[] = [];
  for (const s of signalements) {
    const gravite = graviteDe(s);
    if (s.cloture !== null || gravite === null) continue;
    alertes.push({
      id: s.id,
      robot: s.robot,
      signale: s.signale,
      titre: decrire(s),
      gravite,
      rouge: estRouge(s),
      ancienne: estAncienne(s, maintenant),
    });
  }
  return trierParGravite(alertes);
}
