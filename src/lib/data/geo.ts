import { recupererAltitudes, MAX_POINTS_PAR_REQUETE } from "@/lib/data/elevation";
import {
  assemblerTroncons,
  couperAuxEtapes,
  longueurVolOiseau,
  pointsDePassage,
  segments,
  type Etape,
  type Segment,
} from "@/lib/domain/etapes";
import {
  ecartTropGrand,
  echantillonner,
  LIMITE_RESULTATS,
  lireResultatsPhoton,
  lireRouteOsrm,
  longueurMetres,
  volOiseau,
  type Itineraire,
  type ResultatRecherche,
  type RouteOsrm,
} from "@/lib/domain/itineraire";
import { lireManoeuvresOsrm, type ManoeuvreNav } from "@/lib/domain/navigation";
import { resumerTrajet, type PointGps, type PointTrajet, type ResumeTrajet } from "@/lib/domain/trajet";

/** Photon (Komoot) : recherche d'adresse sur OpenStreetMap, autocomplétion autorisée, sans clé. */
export const URL_RECHERCHE_DEFAUT = "https://photon.komoot.io/api/";
/** OSRM à pied de FOSSGIS (le profil est fixé par l'instance, le segment « driving » est imposé par l'API). */
export const URL_ITINERAIRE_DEFAUT = "https://routing.openstreetmap.de/routed-foot";
export const DELAI_MAX_MS = 8000;
export const LONGUEUR_MAX_REQUETE = 120;
export const LONGUEUR_MIN_REQUETE = 3;
/** Une route à pied plus de 3 fois plus longue que la ligne droite n'aide pas l'explorateur (jugé par tronçon). */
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

/** Un tronçon de l'itinéraire (départ → étape 1, …, dernière étape → arrivée), vrais points raccordés aux bouts. */
export type TronconItineraire = { mode: "pied" | "vol-oiseau"; points: PointGps[] };
type TronconCalcule = TronconItineraire & { manoeuvres: ManoeuvreNav[] };

/**
 * Itinéraire calculé : la ligne envoyée au navigateur (échantillonnée, étapes comprises), ses tronçons complets
 * (pour le résumé par tronçon) et les manœuvres OSRM pour la navigation (vides dès qu'un tronçon est hors piste).
 */
export type ItineraireCalcule = { itineraire: Itineraire; troncons: TronconItineraire[]; manoeuvres: ManoeuvreNav[] };

/** « panne » : OSRM injoignable, trop lent, saturé (429) ou en erreur serveur (inutile d'insister) ; sinon sa réponse brute. */
type AppelOsrm = { panne: true } | { panne: false; json: unknown };

/** Route OSRM à pied par les points donnés, dans l'ordre (étapes comprises), avec les manœuvres (steps=true). */
async function appelerOsrm(points: readonly PointGps[], requete: typeof fetch): Promise<AppelOsrm> {
  let base = process.env.GEO_ITINERAIRE_URL || URL_ITINERAIRE_DEFAUT;
  while (base.endsWith("/")) base = base.slice(0, -1);
  const url = new URL(`${base}/route/v1/driving/${points.map(coordonnees).join(";")}`);
  url.searchParams.set("overview", "full");
  url.searchParams.set("geometries", "geojson");
  url.searchParams.set("steps", "true");
  try {
    const reponse = await requete(url, { headers: ENTETES, signal: AbortSignal.timeout(DELAI_MAX_MS) });
    if (reponse.status >= 500 || reponse.status === 429) return { panne: true };
    return { panne: false, json: await reponse.json().catch(() => null) };
  } catch (erreur) {
    console.error("Itinéraire à pied indisponible", erreur);
    return { panne: true };
  }
}

const volOiseauTroncon = (s: Segment): TronconCalcule => ({ mode: "vol-oiseau", points: volOiseau(s.de, s.a), manoeuvres: [] });

/** Étape de route d'un tronçon (leg OSRM), pour en lire les manœuvres seule. */
function leg(json: unknown, i: number): unknown {
  const routes = (json as { routes?: unknown } | null)?.routes;
  const route: unknown = Array.isArray(routes) ? routes[0] : null;
  const legs = (route as { legs?: unknown } | null)?.legs;
  return Array.isArray(legs) ? legs[i] : null;
}

/**
 * Tronçon à pied si le chemin est raisonnable : bouts raccrochés à moins de ECART_ROUTE_MAX_M, longueur au plus
 * DETOUR_MAX fois la ligne droite (vrais points raccordés). Sinon ligne à vol d'oiseau pour ce tronçon seulement.
 */
function tronconPied(s: Segment, morceau: readonly PointGps[], ecarts: readonly [number, number], manoeuvres: ManoeuvreNav[]): TronconCalcule {
  const points = [s.de, ...morceau, s.a];
  const raisonnable = !ecarts.some(ecartTropGrand) && longueurMetres(points) <= DETOUR_MAX * s.distanceVolOiseauM;
  return raisonnable ? { mode: "pied", points, manoeuvres } : volOiseauTroncon(s);
}

/** Tronçons tirés d'une seule route OSRM passant par toutes les étapes, coupée aux points où OSRM les a raccrochées. */
function tronconsMultipoint(route: RouteOsrm, json: unknown, decoupe: readonly Segment[], etapes: readonly Etape[]): TronconCalcule[] {
  const ecart = (i: number) => (route.ecarts ? (route.ecarts[i] ?? Infinity) : 0);
  const coupes = etapes.map((e, i) => route.ancrages?.[i + 1] ?? e);
  const morceaux = couperAuxEtapes(route.trace, coupes);
  return decoupe.map((s, i) =>
    tronconPied(s, morceaux[i], [ecart(i), ecart(i + 1)], lireManoeuvresOsrm({ routes: [{ legs: [leg(json, i)] }] })),
  );
}

/** Repli quand OSRM a répondu sans route par toutes les étapes : un appel par tronçon, en parallèle. */
async function tronconsUnParUn(decoupe: readonly Segment[], requete: typeof fetch): Promise<TronconCalcule[]> {
  return Promise.all(
    decoupe.map(async (s) => {
      const appel = s.distanceVolOiseauM > 0 ? await appelerOsrm([s.de, s.a], requete) : null;
      const route = appel && !appel.panne ? lireRouteOsrm(appel.json) : null;
      if (!appel || appel.panne || !route) return volOiseauTroncon(s);
      const ecarts: [number, number] = route.ecarts ? [route.ecarts[0] ?? Infinity, route.ecarts.at(-1) ?? Infinity] : [0, 0];
      return tronconPied(s, route.trace, ecarts, lireManoeuvresOsrm(appel.json));
    }),
  );
}

/**
 * Au plus max points en tout une fois les tronçons recollés (jonctions comptées une fois), répartis selon la taille
 * des tronçons. Chaque tronçon garde ses deux bouts : les étapes restent exactement sur la ligne.
 */
export function echantillonnerTroncons(troncons: readonly (readonly PointGps[])[], max: number): PointGps[][] {
  const total = troncons.reduce((s, t) => s + t.length, 0);
  const libre = Math.max(0, max - troncons.length - 1);
  return troncons.map((t) => echantillonner(t, 2 + Math.floor((libre * t.length) / total)));
}

/** Manœuvres du trajet entier : un seul départ et une seule arrivée (OSRM en met à chaque étape). */
function manoeuvresDuTrajet(troncons: readonly TronconCalcule[]): ManoeuvreNav[] {
  if (troncons.some((t) => t.mode !== "pied")) return [];
  const toutes = troncons.flatMap((t) => t.manoeuvres);
  return toutes.filter((m, i) => (m.type !== "depart" || i === 0) && (m.type !== "arrive" || i === toutes.length - 1));
}

function modeEtSource(troncons: readonly TronconItineraire[]): Pick<Itineraire, "mode" | "source"> {
  const aPied = troncons.filter((t) => t.mode === "pied").length;
  if (aPied === troncons.length) return { mode: "pied", source: SOURCE_PIED };
  if (aPied === 0) return { mode: "vol-oiseau", source: SOURCE_VOL_OISEAU };
  const tronconsAPied = aPied > 1 ? `${aPied} tronçons` : "1 tronçon";
  return { mode: "mixte", source: `${SOURCE_PIED} sur ${tronconsAPied} sur ${troncons.length} ; ailleurs, ligne droite à vol d'oiseau (aucun chemin à pied connu)` };
}

/**
 * Itinéraire du départ à l'arrivée en passant par les étapes, dans l'ordre. Tronçon par tronçon : à pied par OSRM
 * quand un chemin raisonnable existe (au plus DETOUR_MAX fois la ligne droite, vrais points raccordés), sinon ligne
 * à vol d'oiseau. Un seul appel OSRM par toutes les étapes ; s'il répond sans route, un appel par tronçon ; s'il est
 * en panne, vol d'oiseau partout sans insister. Ne lève jamais d'erreur : sans réseau, on garde la ligne droite.
 */
export async function calculerItineraire(
  depart: PointGps,
  arrivee: PointGps,
  etapes: readonly Etape[] = [],
  requete: typeof fetch = fetch,
): Promise<ItineraireCalcule> {
  const decoupe = segments(depart, etapes, arrivee);
  let troncons: TronconCalcule[];
  if (longueurVolOiseau(depart, etapes, arrivee) === 0) {
    troncons = decoupe.map(volOiseauTroncon);
  } else {
    const appel = await appelerOsrm(pointsDePassage(depart, etapes, arrivee), requete);
    const route = appel.panne ? null : lireRouteOsrm(appel.json);
    if (route && !appel.panne) troncons = tronconsMultipoint(route, appel.json, decoupe, etapes);
    else if (!appel.panne && etapes.length > 0) troncons = await tronconsUnParUn(decoupe, requete);
    else troncons = decoupe.map(volOiseauTroncon);
  }
  const lignes = echantillonnerTroncons(troncons.map((t) => t.points), MAX_POINTS_ITINERAIRE);
  return {
    itineraire: { ...modeEtSource(troncons), points: assemblerTroncons(lignes) },
    troncons: troncons.map(({ mode, points }) => ({ mode, points })),
    manoeuvres: manoeuvresDuTrajet(troncons),
  };
}

export type ResumeItineraire = Pick<
  ResumeTrajet,
  "distanceM" | "deniveleMonteeM" | "deniveleDescenteM" | "dureeH" | "altitudesIncompletes"
>;

/** Résumé d'un tronçon : distance du tracé complet, durée de l'échantillon altimétré ramenée à cette distance. */
function resumerMorceau(complet: readonly PointGps[], altimetre: readonly PointTrajet[], depart: Date): ResumeItineraire {
  const resume = resumerTrajet(altimetre, depart);
  const distanceM = longueurMetres(complet);
  const rapport = resume.distanceM > 0 ? distanceM / resume.distanceM : 1;
  return {
    distanceM,
    deniveleMonteeM: resume.deniveleMonteeM,
    deniveleDescenteM: resume.deniveleDescenteM,
    dureeH: resume.dureeH * rapport,
    altitudesIncompletes: resume.altitudesIncompletes,
  };
}

/**
 * Résumé de chaque tronçon et du total (somme des tronçons), avec les altitudes réelles d'Open-Meteo demandées en
 * un seul appel sur au plus 100 points répartis entre les tronçons.
 */
export async function resumerTroncons(
  troncons: readonly (readonly PointGps[])[],
  requete: typeof fetch = fetch,
  depart: Date = new Date(),
): Promise<{ resume: ResumeItineraire; troncons: ResumeItineraire[] }> {
  // Les jonctions sont demandées deux fois (une par tronçon) : la marge garde le tout dans une seule requête.
  const echantillons = echantillonnerTroncons(troncons, MAX_POINTS_PAR_REQUETE - (troncons.length - 1));
  const altitudes = await recupererAltitudes(echantillons.flat(), requete);
  let debut = 0;
  const parTroncon = echantillons.map((e, i) => {
    const altimetre = e.map((p, j) => ({ ...p, altitude: altitudes[debut + j] ?? null }));
    debut += e.length;
    return resumerMorceau(troncons[i], altimetre, depart);
  });
  const somme = (cle: "distanceM" | "deniveleMonteeM" | "deniveleDescenteM" | "dureeH") => parTroncon.reduce((s, t) => s + t[cle], 0);
  return {
    resume: {
      distanceM: somme("distanceM"),
      deniveleMonteeM: somme("deniveleMonteeM"),
      deniveleDescenteM: somme("deniveleDescenteM"),
      dureeH: somme("dureeH"),
      altitudesIncompletes: parTroncon.some((t) => t.altitudesIncompletes),
    },
    troncons: parTroncon,
  };
}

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
  return (await resumerTroncons([points], requete, depart)).resume;
}
