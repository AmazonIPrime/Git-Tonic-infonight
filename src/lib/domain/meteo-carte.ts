/**
 * Météo en direct sur la carte : grille de points couvrant la vue, lecture de la réponse Open-Meteo
 * et niveaux de danger (chaleur, vent, UV). Fonctions pures, source de vérité.
 */
import type { Position } from "./cockpit";

export type Bornes = { nord: number; sud: number; est: number; ouest: number };
export type Grille = { pas: number; points: Position[] };

/** Valeurs réelles d'un point, telles que renvoyées par Open-Meteo (unités : °C, %, km/h, degrés, mm). */
export type Mesure = {
  temperature: number;
  ressenti: number;
  humidite: number;
  vent: number;
  rafales: number;
  /** Direction d'où vient le vent, en degrés (0 = nord). */
  direction: number;
  uv: number;
  precipitation: number;
  /** Heure de la mesure, ISO UTC. */
  releveA: string;
};
export type PointMeteo = Position & Mesure & { recuLe: string };

/** Plafond de points par requête : chaque point compte comme un appel dans le quota Open-Meteo. */
export const MAX_POINTS = 30;
/**
 * Pas possibles de la grille, en degrés. Le plus fin (0,1°, environ 11 km) reste à l'échelle des modèles
 * utilisés par Open-Meteo : une grille plus serrée renverrait plusieurs fois la même maille.
 */
export const PAS_GRILLE = [0.1, 0.2, 0.25, 0.5, 1, 2, 5, 10] as const;

const arrondi = (v: number) => Math.round(v * 1e4) / 1e4;

/** Lit et valide les bornes de la vue envoyées par le navigateur ; null si incohérentes. */
export function lireBornes(params: Readonly<Record<string, string | null | undefined>>): Bornes | null {
  const valeurs = (["nord", "sud", "est", "ouest"] as const).map((cle) => {
    const brut = params[cle];
    return typeof brut === "string" && brut.trim() !== "" ? Number(brut) : Number.NaN;
  });
  if (!valeurs.every(Number.isFinite)) return null;
  const [nord, sud, est, ouest] = valeurs;
  const latOk = sud >= -90 && nord <= 90 && sud < nord;
  const lonOk = ouest >= -180 && est <= 180 && ouest < est;
  return latOk && lonOk ? { nord, sud, est, ouest } : null;
}

/** Marge contre les erreurs d'arrondi des flottants (-24.7 / 0.1 = -246.99999...). */
const EPSILON = 1e-9;

function indices(min: number, max: number, pas: number): number[] {
  const premier = Math.floor(min / pas + EPSILON);
  const dernier = Math.max(premier, Math.ceil(max / pas - EPSILON) - 1);
  return Array.from({ length: dernier - premier + 1 }, (_, i) => premier + i);
}

/**
 * Centres des mailles qui recouvrent la vue, alignés sur un quadrillage fixe : un léger déplacement
 * de la carte redemande les mêmes points, déjà en cache. null si la vue est trop large.
 */
export function calculerGrille(b: Bornes): Grille | null {
  for (const pas of PAS_GRILLE) {
    const lats = indices(b.sud, b.nord, pas);
    const lons = indices(b.ouest, b.est, pas);
    if (lats.length * lons.length <= MAX_POINTS) {
      const points = lats.flatMap((i) => lons.map((j) => ({ lat: arrondi((i + 0.5) * pas), lon: arrondi((j + 0.5) * pas) })));
      return { pas, points };
    }
  }
  return null;
}

/** Variables « current » demandées à Open-Meteo, dans l'ordre des champs de `Mesure`. */
const CHAMPS = {
  temperature: "temperature_2m",
  ressenti: "apparent_temperature",
  humidite: "relative_humidity_2m",
  vent: "wind_speed_10m",
  rafales: "wind_gusts_10m",
  direction: "wind_direction_10m",
  uv: "uv_index",
  precipitation: "precipitation",
} as const;
export const VARIABLES_ACTUELLES = Object.values(CHAMPS).join(",");

function objet(v: unknown): Record<string, unknown> {
  return typeof v === "object" && v !== null ? (v as Record<string, unknown>) : {};
}

function lireMesure(lieu: unknown): Mesure | null {
  const c = objet(objet(lieu).current);
  if (typeof c.time !== "string") return null;
  const valeurs: Partial<Record<keyof typeof CHAMPS, number>> = {};
  for (const [cle, champ] of Object.entries(CHAMPS) as [keyof typeof CHAMPS, string][]) {
    const v = c[champ];
    if (typeof v !== "number") return null;
    valeurs[cle] = v;
  }
  // Heures demandées en GMT (fuseau par défaut d'Open-Meteo) : on les marque comme telles.
  return { ...(valeurs as Omit<Mesure, "releveA">), releveA: `${c.time}:00Z` };
}

/**
 * Traduit la réponse Open-Meteo (un objet pour un seul point, un tableau sinon), dans l'ordre des points
 * demandés. Un point dont une valeur manque vaut null : on n'invente rien.
 */
export function lireMesures(reponse: unknown, attendus: number): (Mesure | null)[] | null {
  const lieux = Array.isArray(reponse) ? reponse : [reponse];
  if (lieux.length !== attendus) return null;
  return lieux.map(lireMesure);
}

const versF = (c: number) => (c * 9) / 5 + 32;
const versC = (f: number) => ((f - 32) * 5) / 9;

function rothfusz(t: number, rh: number): number {
  return (
    -42.379 +
    2.04901523 * t +
    10.14333127 * rh -
    0.22475541 * t * rh -
    0.00683783 * t * t -
    0.05481717 * rh * rh +
    0.00122874 * t * t * rh +
    0.00085282 * t * rh * rh -
    0.00000199 * t * t * rh * rh
  );
}

function ajustement(t: number, rh: number): number {
  if (rh < 13 && t >= 80 && t <= 112) return -((13 - rh) / 4) * Math.sqrt((17 - Math.abs(t - 95)) / 17);
  if (rh > 85 && t >= 80 && t <= 87) return ((rh - 85) / 10) * ((87 - t) / 5);
  return 0;
}

/**
 * Indice de chaleur (°C) à l'ombre, méthode du NWS américain (NOAA) : formule simple sous 80 °F,
 * régression de Rothfusz et ajustements au-delà.
 * Source : https://www.wpc.ncep.noaa.gov/html/heatindex_equation.shtml
 */
export function indiceChaleur(temperatureC: number, humidite: number): number {
  const t = versF(temperatureC);
  const simple = 0.5 * (t + 61 + (t - 68) * 1.2 + humidite * 0.094);
  if ((simple + t) / 2 < 80) return versC(simple);
  return versC(rothfusz(t, humidite) + ajustement(t, humidite));
}

/**
 * Catégories de l'indice de chaleur du NWS (NOAA), en °F : prudence 80, prudence extrême 90,
 * danger 103, danger extrême 125. Source : https://www.weather.gov/ama/heatindex (tableau actuel).
 * L'indice vaut à l'ombre ; au soleil le NWS indique jusqu'à +15 °F (environ +8 °C).
 */
export const SEUILS_CHALEUR_C = [80, 90, 103, 125].map(versC);
export const NIVEAUX_CHALEUR = ["normal", "prudence", "prudence extrême", "danger", "danger extrême"] as const;
/** Niveau à partir duquel une maille est un point chaud. */
export const NIVEAU_POINT_CHAUD = 3;

const nbAtteints = (valeur: number, seuils: readonly number[]) => seuils.filter((s) => valeur >= s).length;

/**
 * Chaleur retenue (°C) : la plus haute de la température de l'air, de l'indice NOAA et du ressenti Open-Meteo.
 * Choix de l'équipe, par prudence : par air sec, l'indice NOAA descend sous la température de l'air (cas du Namib)
 * et le ressenti Open-Meteo baisse avec le vent ; on ne classe donc jamais sous la température mesurée.
 */
export function chaleurRetenue(m: Pick<Mesure, "temperature" | "humidite" | "ressenti">): number {
  return Math.max(m.temperature, indiceChaleur(m.temperature, m.humidite), m.ressenti);
}

/** Niveau de chaleur de 0 (normal) à 4 (danger extrême). */
export function niveauChaleur(m: Pick<Mesure, "temperature" | "humidite" | "ressenti">): number {
  return nbAtteints(chaleurRetenue(m), SEUILS_CHALEUR_C);
}

/** Bornes basses (km/h) des forces 1 à 12 de l'échelle de Beaufort (OMM). */
const BEAUFORT_KMH = [1, 6, 12, 20, 29, 39, 50, 62, 75, 89, 103, 118];
const NOMS_BEAUFORT = [
  "calme",
  "très légère brise",
  "légère brise",
  "petite brise",
  "jolie brise",
  "bonne brise",
  "vent frais",
  "grand frais",
  "coup de vent",
  "fort coup de vent",
  "tempête",
  "violente tempête",
  "ouragan",
];

export function forceBeaufort(ventKmh: number): { force: number; nom: string } {
  const force = nbAtteints(ventKmh, BEAUFORT_KMH);
  return { force, nom: NOMS_BEAUFORT[force] };
}

/**
 * Niveau de vent (vent moyen) : 0 sous force 6, 1 (fort) en force 6 et 7, 2 (dangereux) à partir de la force 8
 * « coup de vent ». Paliers choisis par l'équipe sur l'échelle de Beaufort.
 */
export function niveauVent(ventKmh: number): number {
  return nbAtteints(forceBeaufort(ventKmh).force, [6, 8]);
}

/** Catégories de l'indice UV de l'OMS (Global Solar UV Index) : 0-2, 3-5, 6-7, 8-10, 11 et plus. */
const SEUILS_UV = [3, 6, 8, 11];
export const CATEGORIES_UV = ["faible", "modéré", "élevé", "très élevé", "extrême"] as const;

export function categorieUv(uv: number): number {
  return nbAtteints(Math.round(uv), SEUILS_UV);
}

const CARDINAUX = ["N", "NE", "E", "SE", "S", "SO", "O", "NO"];

/** Direction d'où vient le vent, en points cardinaux français. */
export function directionCardinale(degres: number): string {
  const normalise = ((degres % 360) + 360) % 360;
  return CARDINAUX[Math.round(normalise / 45) % 8];
}

export type ResumeVue = {
  points: number;
  pointsChauds: number;
  plusChaud: PointMeteo | null;
  niveauChaleurMax: number;
  temperatureMax: number;
  ventMax: number;
  rafalesMax: number;
  uvMax: number;
  precipitationMax: number;
};

/** Ce qu'il faut retenir de la vue : la maille la plus chaude, le nombre de points chauds et les maxima. */
export function resumerVue(points: readonly PointMeteo[]): ResumeVue {
  let plusChaud: PointMeteo | null = null;
  for (const p of points) {
    if (!plusChaud || chaleurRetenue(p) > chaleurRetenue(plusChaud)) plusChaud = p;
  }
  const max = (f: (p: PointMeteo) => number) => (points.length ? Math.max(...points.map(f)) : 0);
  return {
    points: points.length,
    pointsChauds: points.filter((p) => niveauChaleur(p) >= NIVEAU_POINT_CHAUD).length,
    plusChaud,
    niveauChaleurMax: plusChaud ? niveauChaleur(plusChaud) : 0,
    temperatureMax: max((p) => p.temperature),
    ventMax: max((p) => p.vent),
    rafalesMax: max((p) => p.rafales),
    uvMax: max((p) => p.uv),
    precipitationMax: max((p) => p.precipitation),
  };
}
