import { recupererAltitudes, MAX_POINTS_PAR_REQUETE } from "@/lib/data/elevation";
import {
  echantillonner,
  LIMITE_RESULTATS,
  lireItineraireOsrm,
  lireResultatsPhoton,
  longueurMetres,
  volOiseau,
  type Itineraire,
  type ResultatRecherche,
} from "@/lib/domain/itineraire";
import { distanceMetres, resumerTrajet, type PointGps, type ResumeTrajet } from "@/lib/domain/trajet";

/** Photon (Komoot) : recherche d'adresse sur OpenStreetMap, autocomplétion autorisée, sans clé. */
export const URL_RECHERCHE_DEFAUT = "https://photon.komoot.io/api/";
/** OSRM à pied de FOSSGIS (le profil est fixé par l'instance, le segment « driving » est imposé par l'API). */
export const URL_ITINERAIRE_DEFAUT = "https://routing.openstreetmap.de/routed-foot";
export const DELAI_MAX_MS = 8000;
export const LONGUEUR_MAX_REQUETE = 120;
export const LONGUEUR_MIN_REQUETE = 3;
/** Une route à pied plus de 3 fois plus longue que la ligne droite n'aide pas l'explorateur. */
export const DETOUR_MAX = 3;
/** Points renvoyés au navigateur pour tracer l'itinéraire. */
export const MAX_POINTS_ITINERAIRE = 1000;

/** Identité générique envoyée aux services publics (aucune donnée personnelle). */
const ENTETES = { "User-Agent": "assistant-explorateur/0.1", Accept: "application/json" };

const SOURCE_PIED = "Itinéraire à pied OSRM (FOSSGIS), données © contributeurs OpenStreetMap";
const SOURCE_VOL_OISEAU = "Ligne droite à vol d'oiseau : aucun chemin à pied connu entre ces points";

/** Requête nettoyée : caractères de contrôle retirés, espaces réduits, longueur bornée. */
export function nettoyerRequete(q: string): string {
  return q
    .replaceAll(/[\p{Cc}\p{Cf}]/gu, " ")
    .replaceAll(/\s+/g, " ")
    .trim()
    .slice(0, LONGUEUR_MAX_REQUETE);
}

/**
 * Lieux correspondant à la saisie (au plus LIMITE_RESULTATS), classés près de pres si fourni.
 * Lève une erreur si la source ne répond pas correctement (la route en fait un 502).
 */
export async function rechercherAdresse(q: string, pres?: PointGps | null, requete: typeof fetch = fetch): Promise<ResultatRecherche[]> {
  const texte = nettoyerRequete(q);
  if (texte.length < LONGUEUR_MIN_REQUETE) return [];
  const url = new URL(process.env.GEO_RECHERCHE_URL || URL_RECHERCHE_DEFAUT);
  url.searchParams.set("q", texte);
  url.searchParams.set("limit", String(LIMITE_RESULTATS + 4));
  url.searchParams.set("lang", "fr");
  if (pres) {
    // Deux décimales (~1 km) suffisent à classer les résultats : la position exacte ne sort pas du serveur.
    url.searchParams.set("lat", pres.lat.toFixed(2));
    url.searchParams.set("lon", pres.lon.toFixed(2));
  }
  const reponse = await requete(url, { headers: ENTETES, signal: AbortSignal.timeout(DELAI_MAX_MS) });
  if (!reponse.ok) throw new Error(`Recherche d'adresse : la source a répondu ${reponse.status}`);
  return lireResultatsPhoton(await reponse.json());
}

const coordonnees = (p: PointGps) => `${p.lon.toFixed(6)},${p.lat.toFixed(6)}`;

/** Tracé OSRM à pied, ou null (pas de route, réponse invalide, panne, délai dépassé). */
async function itinerairePied(depart: PointGps, arrivee: PointGps, requete: typeof fetch): Promise<PointGps[] | null> {
  let base = process.env.GEO_ITINERAIRE_URL || URL_ITINERAIRE_DEFAUT;
  while (base.endsWith("/")) base = base.slice(0, -1);
  const url = new URL(`${base}/route/v1/driving/${coordonnees(depart)};${coordonnees(arrivee)}`);
  url.searchParams.set("overview", "full");
  url.searchParams.set("geometries", "geojson");
  try {
    const reponse = await requete(url, { headers: ENTETES, signal: AbortSignal.timeout(DELAI_MAX_MS) });
    return reponse.ok ? lireItineraireOsrm(await reponse.json()) : null;
  } catch (erreur) {
    console.error("Itinéraire à pied indisponible", erreur);
    return null;
  }
}

/**
 * Itinéraire entre deux points : à pied par OSRM quand un chemin raisonnable existe (au plus DETOUR_MAX fois
 * la distance à vol d'oiseau, départ et arrivée réels raccordés au tracé), sinon ligne à vol d'oiseau.
 * Ne lève jamais d'erreur : sans réseau, on garde la ligne droite.
 */
export async function calculerItineraire(depart: PointGps, arrivee: PointGps, requete: typeof fetch = fetch): Promise<Itineraire> {
  const directM = distanceMetres(depart, arrivee);
  const trace = directM > 0 ? await itinerairePied(depart, arrivee, requete) : null;
  if (trace) {
    const points = [depart, ...trace, arrivee];
    if (longueurMetres(points) <= DETOUR_MAX * directM) {
      return { mode: "pied", points: echantillonner(points, MAX_POINTS_ITINERAIRE), source: SOURCE_PIED };
    }
  }
  return { mode: "vol-oiseau", points: volOiseau(depart, arrivee), source: SOURCE_VOL_OISEAU };
}

export type ResumeItineraire = Pick<
  ResumeTrajet,
  "distanceM" | "deniveleMonteeM" | "deniveleDescenteM" | "dureeH" | "altitudesIncompletes"
>;

/**
 * Distance, dénivelé et durée de marche (Tobler) d'un itinéraire, avec les altitudes réelles d'Open-Meteo
 * sur au plus 100 points échantillonnés. La distance est celle du tracé complet ; la durée de l'échantillon
 * est ramenée à cette distance (même allure moyenne).
 */
export async function resumerItineraire(
  points: readonly PointGps[],
  requete: typeof fetch = fetch,
  depart: Date = new Date(),
): Promise<ResumeItineraire> {
  const echantillon = echantillonner(points, MAX_POINTS_PAR_REQUETE);
  const altitudes = await recupererAltitudes(echantillon, requete);
  const resume = resumerTrajet(echantillon.map((p, i) => ({ ...p, altitude: altitudes[i] ?? null })), depart);
  const distanceM = longueurMetres(points);
  const rapport = resume.distanceM > 0 ? distanceM / resume.distanceM : 1;
  return {
    distanceM,
    deniveleMonteeM: resume.deniveleMonteeM,
    deniveleDescenteM: resume.deniveleDescenteM,
    dureeH: resume.dureeH * rapport,
    altitudesIncompletes: resume.altitudesIncompletes,
  };
}
