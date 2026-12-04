import { estPointGps, type PointTrajet } from "@/lib/domain/trajet";

/** Points acceptés au plus : un itinéraire OSRM de plusieurs centaines de km en compte quelques centaines. */
export const MAX_POINTS_DECOUPAGE = 2000;
/** Points dont on demande l'altitude : au-delà, la route est échantillonnée (une requête Open-Meteo par lot de 100). */
export const MAX_POINTS_ALTITUDE = 200;

export type EntreeDecoupage = { points: PointTrajet[]; maxHeuresParJour?: number };

const nombreFini = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Altitude lue : un nombre, ou null si absente ; undefined si la valeur est invalide. */
function lireAltitude(valeur: unknown): number | null | undefined {
  if (valeur === undefined || valeur === null) return null;
  return nombreFini(valeur) ? valeur : undefined;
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

/** Au plus max éléments répartis régulièrement, le premier et le dernier toujours gardés. */
export function echantillonner<T>(liste: readonly T[], max: number): T[] {
  if (liste.length <= max || max < 2) return [...liste];
  const pas = (liste.length - 1) / (max - 1);
  return Array.from({ length: max }, (_, i) => liste[Math.round(i * pas)]);
}

/** Remplit les altitudes manquantes avec celles obtenues pour ces seuls points, dans l'ordre. */
export function completerAltitudes(points: readonly PointTrajet[], obtenues: readonly (number | null)[]): PointTrajet[] {
  let suivante = 0;
  return points.map((p) => (p.altitude === null ? { ...p, altitude: obtenues[suivante++] ?? null } : p));
}
