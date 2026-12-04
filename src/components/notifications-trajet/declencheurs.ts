/**
 * Événements du trajet à signaler, tirés de ce que la navigation calcule déjà (manœuvre, étapes, recalcul, GPS) et de la
 * chaleur de la maille météo sous la position. Fonctions pures : `instantane` résume l'état, `detecter` compare deux
 * instantanés successifs. Rien n'est inventé : sans donnée, aucun événement.
 */
import { APPROCHE_ETAPE_M, formaterDistanceNav, PRECISION_FIABLE_MAX_M, type EtapeNav } from "@/lib/domain/navigation";
import type { Navigation, StatutNavigation } from "@/components/navigation-gps/use-navigation";
import type { EntreeNotification } from "./file";

/** Distances annoncées avant une manœuvre. */
export const SEUIL_MANOEUVRE_LOIN_M = 200;
export const SEUIL_MANOEUVRE_PRES_M = 50;
/** Niveaux de chaleur (meteo-carte.ts) : 3 = danger, 4 = danger extrême. */
export const NIVEAU_CHALEUR_ELEVEE = 3;
export const NIVEAU_CHALEUR_CRITIQUE = 4;

/** Manœuvres qui ne demandent aucun geste : on ne les annonce pas. */
const SANS_GESTE = new Set(["depart", "arrive", "continue", "new name"]);

export type EtatRecalcul = { enCours: boolean; erreur: string | null };
/** Chaleur de la maille météo où se trouve l'explorateur (niveau de 0 à 4, voir niveauChaleur). */
export type ChaleurPosition = { niveau: number; libelle: string; temperatureC: number };

export type Instantane = {
  statut: StatutNavigation;
  manoeuvre: { cle: string; texte: string; distanceM: number } | null;
  etapeProche: { cle: string; nom: string; distanceM: number } | null;
  /** Étapes pas encore atteintes, par clé. */
  etapes: readonly { cle: string; nom: string }[];
  distanceRestanteM: number | null;
  recalcul: EtatRecalcul;
  erreurGps: string | null;
  precisionM: number | null;
  chaleur: ChaleurPosition | null;
};

/** Une étape se reconnaît à sa position et à son nom : sa numérotation change à chaque recalcul. */
export const cleEtape = (e: EtapeNav) => `${e.lat},${e.lon},${e.nom}`;

function manoeuvreDe(nav: Navigation): Instantane["manoeuvre"] {
  const i = nav.vue.instruction;
  if (i?.genre !== "manoeuvre") return null;
  const m = i.manoeuvre;
  if (SANS_GESTE.has(m.type) || m.modificateur === "straight") return null;
  return { cle: `${m.point.lat},${m.point.lon},${m.type}`, texte: i.texte, distanceM: i.distanceM };
}

export function instantane(nav: Navigation, recalcul: EtatRecalcul, restantes: readonly EtapeNav[], chaleur: ChaleurPosition | null): Instantane {
  const { vue, prochaine } = nav;
  return {
    statut: vue.statut,
    manoeuvre: manoeuvreDe(nav),
    etapeProche: prochaine ? { cle: cleEtape(prochaine.etape), nom: prochaine.etape.nom, distanceM: prochaine.distanceM } : null,
    etapes: restantes.map((e) => ({ cle: cleEtape(e), nom: e.nom })),
    distanceRestanteM: vue.distanceRestanteM,
    recalcul,
    erreurGps: vue.erreurGps,
    precisionM: nav.gps.precisionM,
    chaleur,
  };
}

function manoeuvre(apres: Instantane): EntreeNotification[] {
  const m = apres.manoeuvre;
  if (m === null) return [];
  // Un seul seuil à la fois : démarrer à 40 m d'un virage n'annonce pas « dans 200 m » puis « dans 50 m ».
  if (m.distanceM <= SEUIL_MANOEUVRE_PRES_M) {
    return [{ cle: `manoeuvre:${m.cle}:${SEUIL_MANOEUVRE_PRES_M}`, niveau: "important", titre: m.texte, detail: `Dans ${SEUIL_MANOEUVRE_PRES_M} m`, unique: true }];
  }
  if (m.distanceM <= SEUIL_MANOEUVRE_LOIN_M) {
    return [{ cle: `manoeuvre:${m.cle}:${SEUIL_MANOEUVRE_LOIN_M}`, niveau: "info", titre: m.texte, detail: `Dans ${SEUIL_MANOEUVRE_LOIN_M} m`, unique: true }];
  }
  return [];
}

function etapeApprochee(apres: Instantane): EntreeNotification[] {
  const e = apres.etapeProche;
  if (e === null || e.distanceM > APPROCHE_ETAPE_M) return [];
  // La vibration et la lecture vocale de cette approche sont déjà faites par la navigation (alerte « étape »).
  return [{ cle: `etape-proche:${e.cle}`, niveau: "info", titre: `Étape ${e.nom}`, detail: `À moins de ${APPROCHE_ETAPE_M} m`, unique: true, dejaSignalee: true }];
}

function etapeAtteinte(avant: Instantane, apres: Instantane): EntreeNotification[] {
  const restantes = new Set(apres.etapes.map((e) => e.cle));
  return avant.etapes
    .filter((e) => !restantes.has(e.cle))
    .map((e) => ({ cle: `etape-atteinte:${e.cle}`, niveau: "info" as const, titre: `Étape atteinte : ${e.nom}`, unique: true }));
}

function horsItineraire(avant: Instantane, apres: Instantane): EntreeNotification[] {
  if (apres.statut === "hors-itineraire" && avant.statut !== "hors-itineraire") {
    return [{ cle: "hors-itineraire", niveau: "important", titre: "Hors itinéraire", detail: "Reviens vers la ligne ou recalcule.", dejaSignalee: true }];
  }
  // Un recalcul qui aboutit remet sur la ligne par lui-même : « Nouvel itinéraire calculé » suffit.
  if (avant.statut === "hors-itineraire" && apres.statut === "en-route" && !avant.recalcul.enCours) return [{ cle: "retour-itineraire", niveau: "info", titre: "De retour sur l'itinéraire" }];
  return [];
}

function recalcul(avant: Instantane, apres: Instantane): EntreeNotification[] {
  if (!avant.recalcul.enCours && apres.recalcul.enCours) return [{ cle: "recalcul", niveau: "info", titre: "Recalcul de l'itinéraire", detail: "Depuis ta position." }];
  if (avant.recalcul.enCours && !apres.recalcul.enCours) {
    if (apres.recalcul.erreur !== null) return [{ cle: "recalcul", niveau: "important", titre: "Recalcul impossible", detail: apres.recalcul.erreur }];
    return [{ cle: "recalcul", niveau: "info", titre: "Nouvel itinéraire calculé" }];
  }
  return [];
}

function arriveeProche(avant: Instantane, apres: Instantane): EntreeNotification[] {
  const { distanceRestanteM: d } = apres;
  const avantM = avant.distanceRestanteM;
  if (d === null || avantM === null || d > APPROCHE_ETAPE_M || avantM <= APPROCHE_ETAPE_M) return [];
  return [{ cle: "arrivee-proche", niveau: "info", titre: "Arrivée proche", detail: `À ${formaterDistanceNav(d)} du but`, unique: true }];
}

const imprecis = (i: Instantane) => i.precisionM !== null && i.precisionM > PRECISION_FIABLE_MAX_M;

function gps(avant: Instantane, apres: Instantane): EntreeNotification[] {
  if (apres.statut === "attente") return [];
  if (apres.erreurGps !== null && avant.erreurGps === null) {
    return [{ cle: "gps", niveau: "urgence", titre: "Signal GPS perdu", detail: "Indications depuis la dernière position connue." }];
  }
  if (apres.erreurGps === null && avant.erreurGps !== null) return [{ cle: "gps", niveau: "info", titre: "Signal GPS retrouvé" }];
  if (apres.erreurGps === null && imprecis(apres) && !imprecis(avant)) {
    return [{ cle: "gps-imprecis", niveau: "important", titre: "GPS peu précis", detail: `Précision de ${Math.round(apres.precisionM ?? 0)} m : les indications peuvent dériver.` }];
  }
  return [];
}

function chaleur(apres: Instantane): EntreeNotification[] {
  const c = apres.chaleur;
  if (c === null || c.niveau < NIVEAU_CHALEUR_ELEVEE) return [];
  const detail = `${Math.round(c.temperatureC)} °C à ta position, niveau ${c.libelle}. Bois et cherche de l'ombre.`;
  if (c.niveau >= NIVEAU_CHALEUR_CRITIQUE) return [{ cle: "chaleur:critique", niveau: "urgence", titre: "Chaleur critique", detail, unique: true }];
  return [{ cle: "chaleur:elevee", niveau: "important", titre: "Chaleur élevée", detail, unique: true }];
}

/**
 * Notifications à lever entre deux instantanés. Sans `avant` (premier relevé), seuls les événements d'état sont levés
 * (manœuvre proche, étape proche, chaleur) : un changement ne se juge qu'entre deux relevés.
 */
export function detecter(avant: Instantane | null, apres: Instantane): EntreeNotification[] {
  // L'arrivée a son écran : plus rien à signaler.
  if (apres.statut === "arrive") return [];
  const etat = [...manoeuvre(apres), ...etapeApprochee(apres), ...chaleur(apres)];
  if (avant === null) return etat;
  return [...etapeAtteinte(avant, apres), ...horsItineraire(avant, apres), ...recalcul(avant, apres), ...arriveeProche(avant, apres), ...gps(avant, apres), ...etat];
}
