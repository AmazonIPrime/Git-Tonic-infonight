import { cumulsMetres, pointLeLong } from "@/lib/domain/navigation";
import { estPointGps, type PointGps, type PointTrajet } from "@/lib/domain/trajet";

/** Points acceptés au plus : un itinéraire OSRM de plusieurs centaines de km en compte quelques centaines. */
export const MAX_POINTS_DECOUPAGE = 2000;
/** Points dont on demande l'altitude : au-delà, la route est échantillonnée (une requête Open-Meteo par lot de 100). */
export const MAX_POINTS_ALTITUDE = 200;

/** Taille maximale du corps de la requête : 2000 points tiennent dans une centaine de Ko. */
export const MAX_CORPS_OCTETS = 400_000;
/** Altitudes plausibles sur Terre, en mètres : au-delà, la valeur est un relevé faux, pas un relief. */
export const ALTITUDE_MIN_M = -500;
export const ALTITUDE_MAX_M = 9000;

export type EntreeDecoupage = { points: PointTrajet[]; maxHeuresParJour?: number };

const nombreFini = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Altitude lue : un nombre, ou null si absente ; undefined si la valeur est invalide. */
function lireAltitude(valeur: unknown): number | null | undefined {
  if (valeur === undefined || valeur === null) return null;
  return nombreFini(valeur) && valeur >= ALTITUDE_MIN_M && valeur <= ALTITUDE_MAX_M ? valeur : undefined;
}

/**
 * Corps de POST /api/geo/decouper : { points: [{ lat, lon, altitude? }] (2 à MAX_POINTS_DECOUPAGE), maxHeuresParJour? }.
 * null si l'entrée est invalide (le motif n'est pas détaillé : l'appelant répond 400).
 */
export function lireEntreeDecoupage(json: unknown): EntreeDecoupage | null {
  if (typeof json !== "object" || json === null) return null;
  const { points, maxHeuresParJour } = json as Record<string, unknown>;
  if (!Array.isArray(points) || points.length < 2 || points.length > MAX_POINTS_DECOUPAGE) return null;
  if (maxHeuresParJour !== undefined && !nombreFini(maxHeuresParJour)) return null;
  const lus: PointTrajet[] = [];
  for (const p of points) {
    if (!estPointGps(p)) return null;
    const altitude = lireAltitude((p as { altitude?: unknown }).altitude);
    if (altitude === undefined) return null;
    lus.push({ lat: p.lat, lon: p.lon, altitude });
  }
  return maxHeuresParJour === undefined ? { points: lus } : { points: lus, maxHeuresParJour };
}

/** Indices des au plus max éléments répartis régulièrement, le premier et le dernier toujours gardés. */
export function indicesEchantillon(taille: number, max: number): number[] {
  if (taille <= max || max < 2) return Array.from({ length: taille }, (_, i) => i);
  const pas = (taille - 1) / (max - 1);
  return Array.from({ length: max }, (_, i) => Math.round(i * pas));
}

/** Au plus max éléments répartis régulièrement, le premier et le dernier toujours gardés. */
export function echantillonner<T>(liste: readonly T[], max: number): T[] {
  return indicesEchantillon(liste.length, max).map((i) => liste[i]);
}

/** Remplit les altitudes manquantes avec celles obtenues pour ces seuls points, dans l'ordre. */
export function completerAltitudes(points: readonly PointTrajet[], obtenues: readonly (number | null)[]): PointTrajet[] {
  let suivante = 0;
  return points.map((p) => (p.altitude === null ? { ...p, altitude: obtenues[suivante++] ?? null } : p));
}

/**
 * Altitudes de toute la route à partir de celles de l'échantillon (aux indices donnés). La géométrie reste celle de
 * l'itinéraire entier : distances et lieux ne sont pas faussés par l'échantillonnage. Un point entre deux relevés
 * voisins prend l'altitude interpolée selon la distance ; un point dont un voisin relevé manque, ou qui est plus
 * loin que le pas d'échantillonnage, reste sans altitude (jamais de valeur supposée).
 */
export function altitudesSurLaRoute(points: readonly PointTrajet[], indices: readonly number[], echantillon: readonly PointTrajet[]): PointTrajet[] {
  const resultat = points.map((p) => ({ ...p }));
  indices.forEach((indice, k) => {
    resultat[indice].altitude = echantillon[k].altitude;
  });
  const pasMax = indices.reduce((m, indice, k) => (k === 0 ? m : Math.max(m, indice - indices[k - 1])), 1);
  const cumuls = cumulsMetres(points);
  let precedent = -1;
  for (let i = 0; i < resultat.length; i++) {
    if (resultat[i].altitude === null) continue;
    const ecart = i - precedent;
    const avant = precedent >= 0 ? resultat[precedent].altitude : null;
    if (ecart > 1 && ecart <= pasMax && avant !== null) {
      const apres = resultat[i].altitude as number;
      for (let j = precedent + 1; j < i; j++) {
        const part = cumuls[i] > cumuls[precedent] ? (cumuls[j] - cumuls[precedent]) / (cumuls[i] - cumuls[precedent]) : 0;
        resultat[j].altitude = avant + (apres - avant) * part;
      }
    }
    precedent = i;
  }
  return resultat;
}

/** Début de la route jusqu'à finM mètres du départ (le dernier point est placé exactement sur la route). */
export function routeJusqua(route: readonly PointGps[], finM: number): PointGps[] {
  const cumuls = cumulsMetres(route);
  if (finM >= (cumuls.at(-1) ?? 0) || Number.isNaN(finM)) return [...route];
  const n = Math.max(1, cumuls.findIndex((c) => c >= finM));
  return [...route.slice(0, n), pointLeLong(route, cumuls, finM)];
}
