import type { PointGps } from "@/lib/domain/trajet";

/** API d'altitude Open-Meteo (gratuite, sans clé, modèle Copernicus DEM 90 m). */
export const URL_ELEVATION_DEFAUT = "https://api.open-meteo.com/v1/elevation";
/** Limite de l'API par requête. */
export const MAX_POINTS_PAR_REQUETE = 100;

/**
 * Altitudes réelles des points, dans le même ordre. En cas d'échec (réseau, réponse invalide),
 * renvoie null pour les points concernés : jamais de valeur inventée.
 */
export async function recupererAltitudes(points: readonly PointGps[], requete: typeof fetch = fetch): Promise<(number | null)[]> {
  const base = process.env.OPEN_METEO_ELEVATION_URL ?? URL_ELEVATION_DEFAUT;
  const resultat: (number | null)[] = [];
  for (let i = 0; i < points.length; i += MAX_POINTS_PAR_REQUETE) {
    const lot = points.slice(i, i + MAX_POINTS_PAR_REQUETE);
    resultat.push(...(await lotAltitudes(base, lot, requete)));
  }
  return resultat;
}

async function lotAltitudes(base: string, lot: readonly PointGps[], requete: typeof fetch): Promise<(number | null)[]> {
  const url = new URL(base);
  url.searchParams.set("latitude", lot.map((p) => p.lat.toFixed(5)).join(","));
  url.searchParams.set("longitude", lot.map((p) => p.lon.toFixed(5)).join(","));
  try {
    const reponse = await requete(url, { signal: AbortSignal.timeout(8000) });
    if (!reponse.ok) return lot.map(() => null);
    const { elevation } = (await reponse.json()) as { elevation?: unknown };
    if (!Array.isArray(elevation) || elevation.length !== lot.length) return lot.map(() => null);
    return elevation.map((e) => (typeof e === "number" && Number.isFinite(e) ? e : null));
  } catch {
    return lot.map(() => null);
  }
}
