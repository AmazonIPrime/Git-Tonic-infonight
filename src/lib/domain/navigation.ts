/**
 * Navigation en temps réel le long d'un itinéraire : où en est l'explorateur sur la route, à quelle distance est
 * la prochaine étape, dans quelle direction marcher, quand il arrivera. Fonctions pures, sans capteur ni réseau :
 * les hooks de src/components/navigation-gps leur donnent les mesures réelles du téléphone.
 */
import { distanceMetres, estPointGps, type PointGps } from "@/lib/domain/trajet";

/** Étape posée sur la route (point de passage nommé). */
export type EtapeNav = PointGps & { nom: string };

/** Manœuvre d'un itinéraire OSRM (champ maneuver d'un « step ») : type et modificateur gardés tels quels. */
export type ManoeuvreNav = { point: PointGps; type: string; modificateur: string | null; nom: string };

/** Écart minimal à la route avant de dire « hors itinéraire », en mètres. */
export const ECART_HORS_MIN_M = 40;
/** Rayon d'arrivée autour du dernier point de la route, en mètres. */
export const RAYON_ARRIVEE_M = 25;
/** Il faut aussi avoir presque fini la route : sur une boucle (retour au camp), le départ est à côté de l'arrivée. */
export const RESTE_MAX_ARRIVEE_M = 100;
/**
 * Retour en arrière toléré sur la route, en segments, avant de chercher plus loin devant. Plus loin en arrière, on ne
 * revient que si rien ne colle devant (sinon une route qui se recroise ferait sauter la position).
 */
export const RECUL_MAX_SEGMENTS = 3;
/** Au-delà de cette précision (relevé par antenne, premier relevé à froid), un relevé ne fait ni avancer l'ancre ni arriver. */
export const PRECISION_FIABLE_MAX_M = 100;
/** Une étape est passée quand on est à moins de cette distance d'elle le long de la route. */
export const RAYON_ETAPE_M = 25;
/** Distance d'approche d'une étape qui déclenche l'alerte. */
export const APPROCHE_ETAPE_M = 200;
/** En dessous de cette vitesse (1 km/h environ), l'explorateur n'avance pas : on prend la vitesse théorique. */
export const VITESSE_MIN_MS = 0.3;
/** Distance d'anticipation sur la route pour calculer le cap à suivre. */
export const ANTICIPATION_M = 50;

const radians = (deg: number) => (deg * Math.PI) / 180;
const degres = (rad: number) => (rad * 180) / Math.PI;

/** Angle ramené dans [0, 360). */
export function normaliserCap(deg: number): number {
  const r = deg % 360;
  const v = r < 0 ? r + 360 : r;
  // -1e-14 + 360 vaut 360 en flottants : on reste dans [0, 360).
  return v >= 360 ? 0 : v;
}

/** Écart signé de capActuel vers capCible, dans (-180, 180] : positif = à droite. */
export function ecartAngulaire(capCible: number, capActuel: number): number {
  const d = normaliserCap(capCible - capActuel);
  return d > 180 ? d - 360 : d;
}

/** Écart de longitude ramené dans [-180, 180) (une route qui passe l'antiméridien reste continue). */
const ecartLon = (d: number) => normaliserCap(d + 180) - 180;

/** Distances cumulées depuis le départ à chaque point de la route (le premier vaut 0). */
export function cumulsMetres(route: readonly PointGps[]): number[] {
  const cumuls = [0];
  for (let i = 1; i < route.length; i++) cumuls.push(cumuls[i - 1] + distanceMetres(route[i - 1], route[i]));
  return cumuls;
}

type Projection = { index: number; t: number; point: PointGps; ecartM: number };

/** Projection de p sur le segment i (plan équirectangulaire local, juste à l'échelle d'un segment). */
function projeterSurSegment(route: readonly PointGps[], i: number, p: PointGps): Projection {
  const a = route[i];
  const b = route[i + 1];
  const k = Math.cos(radians((a.lat + b.lat) / 2));
  const bx = ecartLon(b.lon - a.lon) * k;
  const by = b.lat - a.lat;
  const px = ecartLon(p.lon - a.lon) * k;
  const py = p.lat - a.lat;
  const l2 = bx * bx + by * by;
  const t = l2 === 0 ? 0 : Math.min(1, Math.max(0, (px * bx + py * by) / l2));
  const point = { lat: a.lat + t * (b.lat - a.lat), lon: ecartLon(a.lon + t * ecartLon(b.lon - a.lon)) };
  return { index: i, t, point, ecartM: distanceMetres(p, point) };
}

const plusProche = (a: Projection | null, b: Projection) => (a === null || b.ecartM < a.ecartM ? b : a);

/**
 * Premier passage de la route qui frôle la position, en partant du segment `debut` et en allant dans le sens `pas`
 * (+1 vers l'arrivée, -1 vers le départ) : on garde le meilleur segment de la première suite de segments sous le
 * seuil. Une route qui se recroise plus loin n'attire donc pas la position vers son autre passage.
 */
function premierPassage(route: readonly PointGps[], p: PointGps, debut: number, seuilM: number, pas: 1 | -1 = 1): Projection | null {
  let meilleure: Projection | null = null;
  for (let i = debut; i >= 0 && i < route.length - 1; i += pas) {
    const proj = projeterSurSegment(route, i, p);
    if (proj.ecartM <= seuilM) meilleure = plusProche(meilleure, proj);
    else if (meilleure) break;
  }
  return meilleure;
}

/** Segment le plus proche entre debut (inclus) et fin (exclue). */
function plusProcheEntre(route: readonly PointGps[], p: PointGps, debut: number, fin: number): Projection | null {
  let meilleure: Projection | null = null;
  for (let i = debut; i < fin; i++) meilleure = plusProche(meilleure, projeterSurSegment(route, i, p));
  return meilleure;
}

export type OptionsSuivi = {
  /** Précision annoncée par le GPS, en mètres : le seuil hors itinéraire s'élargit quand elle se dégrade. */
  precisionM?: number | null;
  /** indexAncre du relevé précédent : la recherche repart de là, en avançant. */
  indexPrecedent?: number | null;
  /** Distances cumulées déjà calculées (cumulsMetres), pour ne pas les refaire à chaque relevé. */
  cumuls?: readonly number[];
};

export type EtatSuivi = {
  indexSegment: number;
  pointProjete: PointGps;
  /** Distance entre la position et la route. */
  ecartM: number;
  seuilHorsM: number;
  horsItineraire: boolean;
  distanceParcourueM: number;
  distanceRestanteM: number;
  distanceTotaleM: number;
  /** Part parcourue, de 0 à 1. */
  progression: number;
  arrivee: boolean;
  /** À repasser en indexPrecedent au relevé suivant (inchangé tant qu'on est hors itinéraire). */
  indexAncre: number | null;
};

/** Seuil hors itinéraire : 40 m, ou deux fois la précision du GPS si elle est plus large. */
export function seuilHorsItineraire(precisionM: number | null | undefined): number {
  return Math.max(ECART_HORS_MIN_M, 2 * (precisionM ?? 0));
}

function projeter(route: readonly PointGps[], position: PointGps, precedent: number | null, seuilM: number): Projection {
  const n = route.length - 1;
  const depart = precedent === null ? 0 : Math.min(Math.max(0, precedent), n - 1);
  const recul = Math.max(0, depart - RECUL_MAX_SEGMENTS);
  return (
    premierPassage(route, position, depart, seuilM) ??
    premierPassage(route, position, recul, seuilM) ??
    // Revenu plus loin en arrière, mais sur la ligne (objet oublié, ancre faussée) : passage le plus récent derrière
    // soi, sinon l'explorateur serait « hors itinéraire » pour toujours en marchant sur la route.
    premierPassage(route, position, recul - 1, seuilM, -1) ??
    (plusProcheEntre(route, position, recul, n) as Projection)
  );
}


/**
 * Situe la position sur la route : segment le plus proche en avançant, écart, distance parcourue et restante,
 * hors itinéraire, arrivée. La route doit compter au moins deux points.
 */
export function suivreItineraire(route: readonly PointGps[], position: PointGps, options: OptionsSuivi = {}): EtatSuivi {
  if (route.length < 2) throw new RangeError("Il faut au moins deux points pour suivre un itinéraire.");
  const cumuls = options.cumuls ?? cumulsMetres(route);
  const precedent = options.indexPrecedent ?? null;
  const seuilHorsM = seuilHorsItineraire(options.precisionM);
  const proj = projeter(route, position, precedent, seuilHorsM);
  const totale = cumuls.at(-1) as number;
  const parcourue = Math.min(totale, cumuls[proj.index] + proj.t * (cumuls[proj.index + 1] - cumuls[proj.index]));
  const restante = Math.max(0, totale - parcourue);
  const horsItineraire = proj.ecartM > seuilHorsM;
  // Un relevé à ± 1 km peut tomber n'importe où sur la route : il ne doit pas déplacer l'ancre (on ne revient que de
  // quelques segments) ni conclure à l'arrivée.
  const fiable = (options.precisionM ?? 0) <= PRECISION_FIABLE_MAX_M;
  return {
    indexSegment: proj.index,
    pointProjete: proj.point,
    ecartM: proj.ecartM,
    seuilHorsM,
    horsItineraire,
    distanceParcourueM: parcourue,
    distanceRestanteM: restante,
    distanceTotaleM: totale,
    progression: totale > 0 ? parcourue / totale : 1,
    arrivee: fiable && distanceMetres(position, route.at(-1) as PointGps) < RAYON_ARRIVEE_M && restante <= RESTE_MAX_ARRIVEE_M,
    indexAncre: horsItineraire || !fiable ? precedent : proj.index,
  };
}

/** Point situé à `distanceM` du départ, le long de la route (borné au départ et à l'arrivée). */
export function pointLeLong(route: readonly PointGps[], cumuls: readonly number[], distanceM: number): PointGps {
  if (distanceM <= 0) return route[0];
  const i = cumuls.findIndex((c) => c >= distanceM);
  if (i === -1) return route.at(-1) as PointGps;
  // cumuls[i - 1] < distanceM <= cumuls[i] : le segment a une longueur non nulle.
  const t = (distanceM - cumuls[i - 1]) / (cumuls[i] - cumuls[i - 1]);
  const a = route[i - 1];
  const b = route[i];
  return { lat: a.lat + t * (b.lat - a.lat), lon: ecartLon(a.lon + t * ecartLon(b.lon - a.lon)) };
}

/** Distance depuis le départ de chaque point, placé sur la route dans l'ordre (un point ne recule pas avant le précédent). */
export function placerSurRoute(route: readonly PointGps[], points: readonly PointGps[], cumuls = cumulsMetres(route)): number[] {
  let index: number | null = null;
  return points.map((p) => {
    const etat = suivreItineraire(route, p, { indexPrecedent: index, cumuls });
    index = etat.indexSegment;
    return etat.distanceParcourueM;
  });
}

export type EtapePlacee = { etape: EtapeNav; distanceDepuisDepartM: number };
export type ProchaineEtape = { etape: EtapeNav; index: number; distanceM: number };

/** Étapes avec leur distance depuis le départ, le long de la route. */
export function placerEtapes(route: readonly PointGps[], etapes: readonly EtapeNav[], cumuls = cumulsMetres(route)): EtapePlacee[] {
  const distances = placerSurRoute(route, etapes, cumuls);
  return etapes.map((etape, i) => ({ etape, distanceDepuisDepartM: distances[i] }));
}

/** Première étape pas encore atteinte et la distance qui reste jusqu'à elle le long de la route ; null après la dernière. */
export function prochaineEtape(etapes: readonly EtapePlacee[], etat: Pick<EtatSuivi, "distanceParcourueM">): ProchaineEtape | null {
  const index = etapes.findIndex((e) => e.distanceDepuisDepartM - etat.distanceParcourueM >= RAYON_ETAPE_M);
  if (index === -1) return null;
  const e = etapes[index];
  return { etape: e.etape, index, distanceM: e.distanceDepuisDepartM - etat.distanceParcourueM };
}

/** Cap initial de a vers b sur le grand cercle, en degrés (0 = nord, 90 = est). */
export function capVers(a: PointGps, b: PointGps): number {
  const [la, lb] = [radians(a.lat), radians(b.lat)];
  const dLon = radians(b.lon - a.lon);
  const y = Math.sin(dLon) * Math.cos(lb);
  const x = Math.cos(la) * Math.sin(lb) - Math.sin(la) * Math.cos(lb) * Math.cos(dLon);
  return normaliserCap(degres(Math.atan2(y, x)));
}

export type Consigne =
  | "tout droit"
  | "légèrement à droite"
  | "à droite"
  | "nettement à droite"
  | "demi-tour"
  | "nettement à gauche"
  | "à gauche"
  | "légèrement à gauche";

const CONSIGNES: readonly Consigne[] = [
  "tout droit",
  "légèrement à droite",
  "à droite",
  "nettement à droite",
  "demi-tour",
  "nettement à gauche",
  "à gauche",
  "légèrement à gauche",
];

const secteur = (deg: number) => Math.round(normaliserCap(deg) / 45) % 8;

/** Direction à prendre par rapport à là où l'on regarde (8 secteurs de 45°). */
export function directionRelative(capCible: number, capActuel: number): Consigne {
  return CONSIGNES[secteur(capCible - capActuel)];
}

const CARDINAUX = ["nord", "nord-est", "est", "sud-est", "sud", "sud-ouest", "ouest", "nord-ouest"] as const;
export type Cardinal = (typeof CARDINAUX)[number];

export function cardinal(cap: number): Cardinal {
  return CARDINAUX[secteur(cap)];
}

/** « Cap 245° sud-ouest ». */
export function formaterCap(cap: number): string {
  return `Cap ${Math.round(normaliserCap(cap)) % 360}° ${cardinal(cap)}`;
}

/** Moyenne circulaire de caps (359° et 1° donnent 0°) ; null sans mesure ou si elles s'annulent. */
export function lisserCap(caps: readonly number[]): number | null {
  let x = 0;
  let y = 0;
  for (const c of caps) {
    x += Math.cos(radians(c));
    y += Math.sin(radians(c));
  }
  if (Math.hypot(x, y) < 1e-6 * Math.max(1, caps.length)) return null;
  return normaliserCap(degres(Math.atan2(y, x)));
}

/** Vitesse de marche prévue (m/s) d'après le résumé du trajet (Tobler) ; null si la durée est inconnue ou nulle. */
export function vitesseTheorique(resume: { distanceM: number; dureeH: number }): number | null {
  const v = resume.distanceM / (resume.dureeH * 3600);
  return Number.isFinite(v) && v > 0 ? v : null;
}

export type EstimationArrivee = { dureeS: number; heure: Date; source: "mesuree" | "theorique" };

/**
 * Durée et heure d'arrivée. Vitesse mesurée (lissée) si l'explorateur avance, sinon vitesse théorique de Tobler ;
 * null si aucune des deux n'est connue : on n'invente pas d'heure.
 */
export function estimerArrivee(
  distanceRestanteM: number,
  vitesseMesureeMs: number | null,
  vitesseTheoriqueMs: number | null,
  maintenant: Date,
): EstimationArrivee | null {
  const avance = vitesseMesureeMs !== null && Number.isFinite(vitesseMesureeMs) && vitesseMesureeMs >= VITESSE_MIN_MS;
  const theoriqueOk = vitesseTheoriqueMs !== null && Number.isFinite(vitesseTheoriqueMs) && vitesseTheoriqueMs > 0;
  let vitesse: number;
  let source: EstimationArrivee["source"];
  if (avance) [vitesse, source] = [vitesseMesureeMs, "mesuree"];
  else if (theoriqueOk) [vitesse, source] = [vitesseTheoriqueMs, "theorique"];
  else return null;
  const dureeS = Math.max(0, distanceRestanteM) / vitesse;
  return { dureeS, heure: new Date(maintenant.getTime() + dureeS * 1000), source };
}

/** Nouvelle vitesse lissée (moyenne exponentielle) : la première mesure est prise telle quelle. */
export function lisserVitesse(precedente: number | null, mesure: number, poids = 0.3): number {
  return precedente === null ? mesure : precedente + poids * (mesure - precedente);
}

const MODIFICATEURS: Record<string, string> = {
  uturn: "faire demi-tour",
  "sharp right": "tourner nettement à droite",
  right: "tourner à droite",
  "slight right": "tourner légèrement à droite",
  straight: "continuer tout droit",
  "slight left": "tourner légèrement à gauche",
  left: "tourner à gauche",
  "sharp left": "tourner nettement à gauche",
};
const RONDS_POINTS = new Set(["roundabout", "rotary", "roundabout turn", "exit roundabout", "exit rotary"]);

const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Manœuvre écrite en clair : « Tourner à gauche sur Piste C14 », « Prendre le rond-point », « Arrivée ». */
export function texteManoeuvre(m: ManoeuvreNav): string {
  if (m.type === "arrive") return "Arrivée";
  let verbe: string;
  if (m.type === "depart") verbe = "partir";
  else if (RONDS_POINTS.has(m.type)) verbe = "prendre le rond-point";
  else verbe = (m.modificateur && MODIFICATEURS[m.modificateur]) || "continuer";
  return majuscule(m.nom ? `${verbe} sur ${m.nom}` : verbe);
}

type Objet = Record<string, unknown>;
const estObjet = (v: unknown): v is Objet => typeof v === "object" && v !== null && !Array.isArray(v);

function manoeuvreOsrm(step: unknown): ManoeuvreNav | null {
  if (!estObjet(step) || !estObjet(step.maneuver)) return null;
  const { location, type, modifier } = step.maneuver;
  const point = Array.isArray(location) ? { lat: location[1] as unknown, lon: location[0] as unknown } : null;
  if (!estPointGps(point) || typeof type !== "string") return null;
  return {
    point: { lat: point.lat, lon: point.lon },
    type,
    modificateur: typeof modifier === "string" ? modifier : null,
    nom: typeof step.name === "string" ? step.name.trim() : "",
  };
}

/** Manœuvres de la première route d'une réponse OSRM demandée avec steps=true ; liste vide sinon. */
export function lireManoeuvresOsrm(json: unknown): ManoeuvreNav[] {
  if (!estObjet(json) || !Array.isArray(json.routes) || !estObjet(json.routes[0])) return [];
  const legs = json.routes[0].legs;
  if (!Array.isArray(legs)) return [];
  return legs
    .flatMap((leg) => (estObjet(leg) && Array.isArray(leg.steps) ? (leg.steps as unknown[]) : []))
    .map(manoeuvreOsrm)
    .filter((m): m is ManoeuvreNav => m !== null);
}

export type ManoeuvrePlacee = { manoeuvre: ManoeuvreNav; distanceDepuisDepartM: number };

export function placerManoeuvres(route: readonly PointGps[], manoeuvres: readonly ManoeuvreNav[], cumuls = cumulsMetres(route)): ManoeuvrePlacee[] {
  const distances = placerSurRoute(route, manoeuvres.map((m) => m.point), cumuls);
  return manoeuvres.map((manoeuvre, i) => ({ manoeuvre, distanceDepuisDepartM: distances[i] }));
}

export type Instruction =
  | { genre: "manoeuvre"; texte: string; distanceM: number; manoeuvre: ManoeuvreNav }
  | { genre: "cap"; texte: string; distanceM: number; cap: number };

/** Une manœuvre déjà à moins de ce seuil derrière soi est faite. */
const MANOEUVRE_FAITE_M = 5;

/**
 * Instruction à afficher : la prochaine manœuvre OSRM s'il y en a, sinon (hors piste, vol d'oiseau, trajet tracé à
 * la main) un cap à suivre jusqu'à la prochaine étape ou l'arrivée : « Cap 245° sud-ouest ».
 */
export function choisirInstruction(
  etat: Pick<EtatSuivi, "distanceParcourueM">,
  manoeuvres: readonly ManoeuvrePlacee[],
  repli: { cap: number; distanceM: number },
): Instruction {
  const suivante = manoeuvres.find((m) => m.distanceDepuisDepartM - etat.distanceParcourueM > MANOEUVRE_FAITE_M);
  if (suivante) {
    return {
      genre: "manoeuvre",
      texte: texteManoeuvre(suivante.manoeuvre),
      distanceM: suivante.distanceDepuisDepartM - etat.distanceParcourueM,
      manoeuvre: suivante.manoeuvre,
    };
  }
  return { genre: "cap", texte: formaterCap(repli.cap), distanceM: Math.max(0, repli.distanceM), cap: normaliserCap(repli.cap) };
}

/** Phrase complète d'une instruction : « Cap 245° sud-ouest, 1,2 km ». */
export function phraseInstruction(i: Instruction): string {
  return `${i.texte}, ${formaterDistanceNav(i.distanceM)}`;
}

/** Distance lisible : « 8 m », « 850 m », « 1,2 km », « 12 km ». */
export function formaterDistanceNav(metres: number): string {
  const m = Math.max(0, metres);
  if (m < 100) return `${Math.round(m)} m`;
  const dizaines = Math.round(m / 10) * 10;
  if (dizaines < 1000) return `${dizaines} m`;
  if (m < 9950) return `${(m / 1000).toFixed(1).replace(".", ",")} km`;
  return `${Math.round(m / 1000)} km`;
}

/** Durée lisible : « moins d'1 min », « 12 min », « 1 h 05 ». */
export function formaterDureeNav(secondes: number): string {
  const minutes = Math.round(Math.max(0, secondes) / 60);
  if (minutes < 1) return "moins d'1 min";
  if (minutes < 60) return `${minutes} min`;
  const reste = minutes % 60;
  return `${Math.floor(minutes / 60)} h ${String(reste).padStart(2, "0")}`;
}

/** Heure locale du téléphone : « 14 h 05 ». */
export function formaterHeure(date: Date): string {
  return `${date.getHours()} h ${String(date.getMinutes()).padStart(2, "0")}`;
}
