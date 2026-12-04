/**
 * Progression de la navigation, relevé GPS après relevé : position sur la route, vitesse et cap mesurés, état hors
 * itinéraire (avec hystérésis), arrivée, alertes. Fonctions pures : useNavigation les appelle à chaque relevé réel.
 */
import {
  APPROCHE_ETAPE_M,
  capVers,
  cumulsMetres,
  lisserVitesse,
  placerEtapes,
  placerManoeuvres,
  prochaineEtape,
  suivreItineraire,
  type EtapeNav,
  type EtapePlacee,
  type EtatSuivi,
  type ManoeuvreNav,
  type ManoeuvrePlacee,
  type ProchaineEtape,
} from "@/lib/domain/navigation";
import { distanceMetres, type PointGps } from "@/lib/domain/trajet";

/** Déplacement minimal (ou précision du GPS si elle est pire) pour mesurer une vitesse et un cap : sinon c'est le bruit. */
export const BOUGE_MIN_M = 10;
/**
 * Vitesse la plus haute crédible à pied (4 m/s, plus de 14 km/h) : au-delà, c'est un saut du GPS (premier relevé
 * satellite après un relevé par antenne, multitrajet), pas un déplacement. La vitesse d'avant est gardée.
 */
export const VITESSE_MAX_MS = 4;
/** Sans déplacement pendant ce temps, l'explorateur est arrêté. */
export const ARRET_S = 30;
/** Une fois hors itinéraire, on n'en sort qu'en revenant sous 60 % du seuil : pas de rafale d'alertes à la limite. */
export const REARMEMENT_HORS = 0.6;

export type Releve = { position: PointGps; precisionM: number | null; mesureeLe: Date };

/** Route prête à suivre : cumuls, étapes et manœuvres placées une fois pour toutes. */
export type RoutePreparee = {
  route: readonly PointGps[];
  cumuls: number[];
  etapes: EtapePlacee[];
  manoeuvres: ManoeuvrePlacee[];
};

export function preparerRoute(route: readonly PointGps[], etapes: readonly EtapeNav[], manoeuvres: readonly ManoeuvreNav[]): RoutePreparee {
  const cumuls = cumulsMetres(route);
  return { route, cumuls, etapes: placerEtapes(route, etapes, cumuls), manoeuvres: placerManoeuvres(route, manoeuvres, cumuls) };
}

type Ancre = { point: PointGps; parcourueM: number; t: number };
export type Mouvement = { ancre: Ancre; vitesseMs: number | null; capGps: number | null };

export type GenreAlerte = "hors" | "etape" | "arrivee";
/** Dernière alerte levée ; numero change à chaque nouvelle alerte (vibration et annonce une seule fois). */
export type Alerte = { genre: GenreAlerte; cle: string; numero: number; nomEtape: string | null };

export type Progression = {
  mesureMs: number;
  suivi: EtatSuivi;
  prochaine: ProchaineEtape | null;
  mouvement: Mouvement;
  hors: boolean;
  /** L'explorateur a déjà été sur la route : avant, être loin n'est pas « sortir » de l'itinéraire. */
  dejaSurRoute: boolean;
  arrive: boolean;
  alertees: readonly string[];
  alerte: Alerte | null;
};

function mouvementSuivant(prec: Mouvement | null, releve: Releve, suivi: EtatSuivi): Mouvement {
  const t = releve.mesureeLe.getTime();
  const ici: Ancre = { point: releve.position, parcourueM: suivi.distanceParcourueM, t };
  if (prec === null) return { ancre: ici, vitesseMs: null, capGps: null };
  const dt = (t - prec.ancre.t) / 1000;
  if (dt <= 0) return prec;
  const deplacementM = distanceMetres(prec.ancre.point, releve.position);
  if (deplacementM >= Math.max(BOUGE_MIN_M, releve.precisionM ?? 0)) {
    // Sur la route, la vitesse utile est celle qui rapproche de l'arrivée ; hors route, le déplacement lui-même.
    const avanceM = suivi.horsItineraire ? deplacementM : Math.max(0, suivi.distanceParcourueM - prec.ancre.parcourueM);
    // Saut impossible à pied : l'ancre passe au nouveau point (le relevé suivant se mesure depuis lui), mais ni la
    // vitesse ni le cap ne bougent (sans vitesse mesurée, l'heure d'arrivée reste sur la vitesse prévue).
    if (Math.max(avanceM, deplacementM) / dt > VITESSE_MAX_MS) return { ancre: ici, vitesseMs: prec.vitesseMs, capGps: prec.capGps };
    const precedente = prec.vitesseMs === 0 ? null : prec.vitesseMs;
    return { ancre: ici, vitesseMs: lisserVitesse(precedente, avanceM / dt), capGps: capVers(prec.ancre.point, releve.position) };
  }
  if (dt >= ARRET_S) return { ancre: ici, vitesseMs: 0, capGps: null };
  return prec;
}

function cleAlerte(arrive: boolean, horsAlerte: boolean, prochaine: ProchaineEtape | null): { genre: GenreAlerte; cle: string } | null {
  if (arrive) return { genre: "arrivee", cle: "arrivee" };
  if (horsAlerte) return { genre: "hors", cle: "hors" };
  // Clé tirée de l'étape elle-même, pas de son rang : après un recalcul, la liste des étapes restantes est renumérotée.
  if (prochaine && prochaine.distanceM <= APPROCHE_ETAPE_M) {
    const { lat, lon, nom } = prochaine.etape;
    return { genre: "etape", cle: `etape:${lat},${lon},${nom}` };
  }
  return null;
}

/** Alertes d'une route remplacée par un recalcul : les étapes déjà annoncées le restent, le reste repart à zéro. */
function heritage(ancienne: Pick<Progression, "alertees" | "alerte"> | null | undefined) {
  return { alertees: (ancienne?.alertees ?? []).filter((c) => c.startsWith("etape:")), alerte: ancienne?.alerte ?? null };
}

/**
 * Prend en compte un nouveau relevé GPS réel. `prec` vaut null au premier relevé ou sur une nouvelle route ; sur une
 * route recalculée, `ancienne` est la progression sur la route précédente (étapes déjà annoncées, numéro d'alerte).
 */
export function avancer(
  prec: Progression | null,
  releve: Releve,
  route: RoutePreparee,
  ancienne: Pick<Progression, "alertees" | "alerte"> | null = null,
): Progression {
  const suivi = suivreItineraire(route.route, releve.position, {
    precisionM: releve.precisionM,
    indexPrecedent: prec?.suivi.indexAncre ?? null,
    cumuls: route.cumuls,
  });
  const hors = prec?.hors ? suivi.ecartM > suivi.seuilHorsM * REARMEMENT_HORS : suivi.horsItineraire;
  // Lu sur l'état verrouillé : rejoindre la route depuis l'extérieur (30 m, encore « hors » par hystérésis) n'est pas en sortir.
  const dejaSurRoute = (prec?.dejaSurRoute ?? false) || !hors;
  const arrive = (prec?.arrive ?? false) || suivi.arrivee;
  const prochaine = prochaineEtape(route.etapes, suivi);

  const declencheur = cleAlerte(arrive, hors && dejaSurRoute, prochaine);
  // Le retour sur la route réarme l'alerte « hors itinéraire » ; une étape ou l'arrivée ne sonnent qu'une fois.
  const avant = prec ?? heritage(ancienne);
  let alertees = avant.alertees.filter((c) => c !== "hors" || hors);
  let alerte = avant.alerte;
  if (declencheur && !alertees.includes(declencheur.cle)) {
    alertees = [...alertees, declencheur.cle];
    const nomEtape = declencheur.genre === "etape" && prochaine ? prochaine.etape.nom : null;
    alerte = { ...declencheur, numero: (alerte?.numero ?? 0) + 1, nomEtape };
  }

  return {
    mesureMs: releve.mesureeLe.getTime(),
    suivi,
    prochaine,
    mouvement: mouvementSuivant(prec?.mouvement ?? null, releve, suivi),
    hors,
    dejaSurRoute,
    arrive,
    alertees,
    alerte,
  };
}

/** Phrase courte annoncée (lecteur d'écran) avec la vibration. */
export function messageAlerte(alerte: Alerte | null, nomArrivee: string | null): string {
  if (alerte === null) return "";
  if (alerte.genre === "arrivee") return nomArrivee ? `Tu es arrivé : ${nomArrivee}.` : "Tu es arrivé.";
  if (alerte.genre === "hors") return "Hors itinéraire. Reviens vers la ligne ou recalcule.";
  const etape = alerte.nomEtape ? `Étape ${alerte.nomEtape}` : "Prochaine étape";
  return `${etape} à moins de ${APPROCHE_ETAPE_M} m.`;
}

/** Motifs de vibration (ms) : l'écart se sent plus long que l'approche d'une étape. */
export const VIBRATIONS: Record<GenreAlerte, number[]> = {
  hors: [250, 120, 250, 120, 250],
  etape: [180],
  arrivee: [300, 120, 300],
};
