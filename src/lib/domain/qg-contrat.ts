/**
 * Chantier C5 : CONTRAT partagé de la télé-assistance (téléphone de l'explorateur → serveur → QG « Star Command »).
 * Types et bornes seulement, aucune logique : la logique vit dans qg.ts, qg-validation.ts, qg-etat.ts (agent données),
 * qg-telephone.ts et qg-chute.ts (agent explorateur). Propriétaire : agent données. Les agents explorateur et QG
 * l'importent et ne le modifient jamais ; un changement passe par l'agent données et se signale aux deux autres.
 */
import type { NiveauVigilance, Statut } from "./qg";
import type { Niveau as NiveauChaleur } from "./sante";
import type { AlerteRobot } from "./sante-robots";
import type { PointGps } from "./trajet";

/* ------------------------------------------------------------------ Bornes partagées */

/** Bornes des envois du téléphone : le serveur refuse au-delà (413 pour la taille, 400 pour le reste). */
export const BORNES_ENVOI = {
  /** Taille maximale du corps JSON d'un POST /api/qg/* (octets). */
  corpsMaxOctets: 32_768,
  /** Battements par requête (vidage de la file hors ligne par paquets). */
  battementsParRequete: 50,
  /** Événements par requête. */
  evenementsParRequete: 20,
  /** Contacts d'urgence synchronisés. */
  contactsMax: 10,
  /** Âge maximal d'un horodatage d'origine accepté : l'explorateur peut rester des jours sans réseau. */
  ageMaxJours: 30,
  /** Identifiant client : crypto.randomUUID(), 8 à 64 caractères [A-Za-z0-9-]. */
  idClientMin: 8,
  idClientMax: 64,
  /** Nom de l'opérateur QG qui acquitte (après trim). */
  operateurMax: 40,
} as const;

/** Cadence du battement envoyé par le téléphone, et seuils d'un « changement notable » qui déclenche un envoi immédiat. */
export const CADENCE_BATTEMENT = {
  intervalleMs: 3 * 60_000,
  distanceNotableM: 150,
  ecartBatterieNotable: 0.05,
  /** Batterie faible (fraction 0..1) : changement notable au franchissement, constat « à surveiller » au QG. */
  batterieFaible: 0.2,
} as const;

/** Rafraîchissement du tableau de bord du QG (GET /api/qg/etat). */
export const INTERVALLE_ETAT_QG_MS = 15_000;

/* ------------------------------------------------------------------ Téléphone → serveur */

/** Dernière position GPS réelle (Geolocation API) ; jamais inventée. */
export type PositionEntrante = { lat: number; lon: number; precisionM: number | null; mesureeLe: string };
/** Battery Status API (Chromium seulement) ; absente ailleurs : null, jamais une valeur supposée. */
export type BatterieEntrante = { niveau: number; enCharge: boolean | null };
/** Activité vue par DeviceMotion depuis le battement précédent. */
export type ActiviteEntrante = { mouvement: boolean; intensiteMax: number | null };

export const RAISONS_BATTEMENT = ["demarrage", "periodique", "position", "batterie", "mouvement", "reprise_reseau"] as const;
export type RaisonBattement = (typeof RAISONS_BATTEMENT)[number];

/** POST /api/qg/battement : le téléphone dit « je suis là, voici ce que je sais ». Ce n'est PAS un signe de vie de l'explorateur. */
export type BattementEntrant = {
  /** crypto.randomUUID() du téléphone : dédoublonne les renvois de la file hors ligne (INSERT OR IGNORE). */
  id: string;
  /** Horodatage d'origine (ISO), conservé à travers la file hors ligne. */
  mesureLe: string;
  raison: RaisonBattement;
  position: PositionEntrante | null;
  batterie: BatterieEntrante | null;
  activite: ActiviteEntrante | null;
};
export type RequeteBattement = { battements: BattementEntrant[] };

export const TYPES_EVENEMENT = [
  "checkin",
  "sos",
  "sos_annule",
  "chute",
  "chute_annulee",
  "relance_sans_reponse",
  "pause",
  "reprise",
] as const;
export type TypeEvenement = (typeof TYPES_EVENEMENT)[number];

/**
 * POST /api/qg/evenement : geste ou alerte de l'explorateur, mis en file hors ligne comme les battements.
 * chute : 30 s sans réponse à « Tu es tombé ? » ; chute_annulee : « Je vais bien » dans les 30 s (journal seulement).
 * pause : télé-assistance suspendue jusqu'à `jusqua` (12 h au plus) ; reprise : fin anticipée.
 * sos_annule : `cible` = id du SOS annulé, null = tous les SOS ouverts.
 */
export type EvenementEntrant = {
  /** crypto.randomUUID() du téléphone : dédoublonne les renvois de la file hors ligne (INSERT OR IGNORE). */
  id: string;
  type: TypeEvenement;
  date: string;
  position: PositionEntrante | null;
  jusqua?: string | null;
  cible?: string | null;
};
export type RequeteEvenement = { evenements: EvenementEntrant[] };

/** Réponse commune des POST : chaque id est accepté (enregistré, ou déjà connu) ou refusé (invalide, à ne pas renvoyer). */
export type ReponseEnvoi = { acceptes: string[]; refuses: string[] };

/** PUT /api/qg/contacts : liste complète des contacts d'urgence du téléphone (remplace la précédente). */
export type ContactUrgenceQg = { nom: string; telephone: string };
export type RequeteContacts = { contacts: ContactUrgenceQg[] };

/* ------------------------------------------------------------------ Serveur → QG (GET /api/qg/etat) */

/** Seules les constats « alerte » s'acquittent ; « à surveiller » ne sonne pas. */
export type Acquittement = { par: string; le: string };

export type ConstatQg = {
  /** Clé opaque et stable de la cause (ex. « sos:12 », « inactivite:2026-12-03T21:55:00.000Z ») : renvoyée telle quelle à acquitterAlerteQg. */
  cle: string;
  gravite: Exclude<Statut, "ok">;
  /** Une phrase, lisible d'un coup d'œil. */
  message: string;
  acquittement: Acquittement | null;
};

export type PositionQg = { lat: number; lon: number; precisionM: number | null; mesureeLe: string };
export type PointTrace = { lat: number; lon: number; mesureeLe: string };

export type TelephoneQg = {
  dernierBattement: string | null;
  minutesDepuisBattement: number | null;
  batterie: { niveau: number; enCharge: boolean | null; mesureeLe: string } | null;
  /** Pause demandée par l'explorateur, en cours ; null sinon. */
  pause: { depuis: string; jusqua: string } | null;
};

/** Risque de coup de chaleur, calculé par src/lib/domain/sante.ts (evaluerRisque), jamais recopié. */
export type ChaleurQg = {
  niveau: NiveauChaleur | null;
  titre: string;
  reporter: boolean;
  recommandation: string | null;
  calculeLe: string;
};

export type MesureVigilance = { date: string; tempsMedianMs: number; niveau: NiveauVigilance };
/** Tendance des temps de réaction : le dernier test comparé à la moyenne des précédents de l'explorateur lui-même. */
export type TendanceVigilance = {
  /** Ordre chronologique, 20 au plus : la série du mini-graphique. */
  serie: MesureVigilance[];
  dernier: MesureVigilance | null;
  /** Moyenne des tests précédents (hors dernier) ; null sous 3 tests précédents. */
  moyenneMs: number | null;
  /** (dernier − moyenne) / moyenne × 100, arrondi ; null sans moyenne. */
  ecartPourcent: number | null;
  /** Dernier test au moins 20 % plus lent que la moyenne. */
  ralentissement: boolean;
};

export type TypeJournal =
  | "checkin"
  | "mouvement"
  | "test"
  | "relance_sans_reponse"
  | "sos"
  | "sos_annule"
  | "chute"
  | "chute_annulee"
  | "pause"
  | "reprise"
  | "acquittement";

export type EntreeJournal = {
  /** `${type}:${id en base}` : clé React stable. */
  id: string;
  type: TypeJournal;
  date: string;
  titre: string;
  detail: string | null;
  gravite: Statut | "info";
  position: PointGps | null;
  acquittement: Acquittement | null;
  /** SOS ou chute clos : par l'explorateur (annulation, « Je vais bien ») ou par le QG. */
  clos: { le: string; par: string } | null;
  /** Id en base d'un SOS ou d'une chute encore ouverts : à passer à cloreEvenementQg ; null sinon. */
  idEvenement: number | null;
};

export type EtatConsolide = {
  genereLe: string;
  statut: Statut;
  /** La raison du statut en une phrase (le constat le plus grave, ou « Tout va bien : … »). */
  raison: string;
  /** Du plus grave au moins grave. */
  constats: ConstatQg[];
  /** Au moins un constat « alerte » non acquitté : pilote le son et la vibration du QG. */
  alerteNonAcquittee: boolean;
  dernierSigne: { type: "checkin" | "mouvement" | "test"; date: string; minutesDepuis: number } | null;
  telephone: TelephoneQg;
  position: PositionQg | null;
  /** Positions réelles des 6 dernières heures, ordre chronologique, 500 points au plus. */
  trace: PointTrace[];
  chaleur: ChaleurQg | null;
  robots: AlerteRobot[];
  /** Dernier trajet PLANIFIÉ (table trajets) : pas forcément en cours, la navigation de /carte reste sur le téléphone. */
  trajet: { id: number; nom: string; creeLe: string; points: PointGps[] } | null;
  vigilance: TendanceVigilance;
  /** Journal unifié, du plus récent au plus ancien, 50 entrées au plus. */
  journal: EntreeJournal[];
  contacts: { liste: ContactUrgenceQg[]; misAJourLe: string | null };
};
