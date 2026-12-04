/**
 * Itinéraire entre un départ et une arrivée : lecture des réponses Photon (recherche d'adresse) et OSRM
 * (itinéraire à pied), ligne à vol d'oiseau et échantillonnage. Fonctions pures, sans réseau.
 */
import { distanceMetres, estPointGps, RAYON_TERRE_M, type PointGps } from "@/lib/domain/trajet";

export type ResultatRecherche = { nom: string; detail: string; lat: number; lon: number };
/** « mixte » : à pied sur certains tronçons entre étapes, à vol d'oiseau sur les autres. */
export type ModeItineraire = "pied" | "vol-oiseau" | "mixte";
export type Itineraire = { mode: ModeItineraire; points: PointGps[]; source: string };

/** Nombre maximal de résultats de recherche renvoyés. */
export const LIMITE_RESULTATS = 6;
/**
 * Au-delà de cet écart entre le point demandé et la route la plus proche, OSRM n'a pas trouvé de chemin utile.
 * 1 km de marche hors sentier pour rejoindre la piste reste raisonnable (Sossusvlei est à ~640 m de la piste) ;
 * le cas du désert (points raccrochés à une piste à des dizaines de km) reste écarté.
 */
export const ECART_ROUTE_MAX_M = 1000;
/** Pas par défaut de la ligne à vol d'oiseau. */
export const PAS_VOL_OISEAU_M = 1000;
/** Plafond de points de la ligne à vol d'oiseau, quel que soit le pas. */
export const MAX_POINTS_VOL_OISEAU = 500;

type Objet = Record<string, unknown>;

const estObjet = (v: unknown): v is Objet => typeof v === "object" && v !== null && !Array.isArray(v);
const texte = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

/** [lon, lat] GeoJSON vers un point validé, null sinon. */
function pointGeoJson(c: unknown): PointGps | null {
  if (!Array.isArray(c) || c.length < 2) return null;
  const point = { lat: c[1] as unknown, lon: c[0] as unknown };
  return estPointGps(point) ? { lat: point.lat, lon: point.lon } : null;
}

/** Nom affiché : le nom du lieu, sinon « numéro rue ». */
function nomPhoton(p: Objet): string {
  const nom = texte(p.name);
  if (nom) return nom;
  return [texte(p.housenumber), texte(p.street)].filter(Boolean).join(" ");
}

/** Précision lisible : code postal et ville, quartier, région, pays (sans répéter le nom). */
function detailPhoton(p: Objet, nom: string): string {
  const nomVille = texte(p.city);
  const ville = [texte(p.postcode), nomVille].filter(Boolean).join(" ");
  const quartier = texte(p.locality) || texte(p.district);
  const parties = [ville, quartier === nomVille ? "" : quartier, texte(p.state), texte(p.country)];
  return parties.filter((v, i) => v && v !== nom && parties.indexOf(v) === i).join(", ");
}

function resultatPhoton(f: unknown): ResultatRecherche | null {
  if (!estObjet(f) || !estObjet(f.properties) || !estObjet(f.geometry)) return null;
  const point = pointGeoJson(f.geometry.coordinates);
  const nom = nomPhoton(f.properties);
  if (!point || !nom) return null;
  return { nom, detail: detailPhoton(f.properties, nom), lat: point.lat, lon: point.lon };
}

/**
 * Résultats d'une réponse Photon (GeoJSON FeatureCollection). Tolérant : les entrées invalides sont ignorées,
 * les doublons (même libellé, ex. une ville présente comme relation et comme contour) ne sont gardés qu'une fois.
 */
export function lireResultatsPhoton(json: unknown): ResultatRecherche[] {
  if (!estObjet(json) || !Array.isArray(json.features)) return [];
  const vus = new Set<string>();
  const resultats: ResultatRecherche[] = [];
  for (const f of json.features) {
    const r = resultatPhoton(f);
    const cle = r ? `${r.nom}|${r.detail}` : "";
    if (!r || vus.has(cle)) continue;
    vus.add(cle);
    resultats.push(r);
    if (resultats.length === LIMITE_RESULTATS) break;
  }
  return resultats;
}

/** Écart (m) entre un point demandé et la route où OSRM l'a raccroché ; Infinity s'il est illisible. */
function ecartWaypoint(w: unknown): number {
  const ecart = estObjet(w) ? w.distance : null;
  return typeof ecart === "number" && !Number.isNaN(ecart) ? ecart : Infinity;
}

/**
 * Route OSRM lue sans jugement : tracé complet, et pour chaque point demandé (départ, étapes, arrivée) l'écart à
 * la route et le point où OSRM l'a raccroché. ecarts et ancrages valent null si la réponse n'a pas de waypoints.
 */
export type RouteOsrm = { trace: PointGps[]; ecarts: number[] | null; ancrages: (PointGps | null)[] | null };

/** Tracé et waypoints de la première route d'une réponse OSRM (geometries=geojson) ; null sans route valide. */
export function lireRouteOsrm(json: unknown): RouteOsrm | null {
  if (!estObjet(json) || json.code !== "Ok" || !Array.isArray(json.routes)) return null;
  const route: unknown = json.routes[0];
  if (!estObjet(route) || !estObjet(route.geometry) || !Array.isArray(route.geometry.coordinates)) return null;
  const points = route.geometry.coordinates.map(pointGeoJson);
  if (points.length < 2 || points.some((p) => p === null)) return null;
  const waypoints = Array.isArray(json.waypoints) ? (json.waypoints as unknown[]) : null;
  return {
    trace: points as PointGps[],
    ecarts: waypoints && waypoints.map(ecartWaypoint),
    ancrages: waypoints && waypoints.map((w) => (estObjet(w) ? pointGeoJson(w.location) : null)),
  };
}

/** Vrai si un point demandé a été raccroché à plus de ECART_ROUTE_MAX_M (ou à une distance illisible). */
export function ecartTropGrand(ecart: number): boolean {
  return ecart > ECART_ROUTE_MAX_M;
}

/**
 * Tracé de la première route d'une réponse OSRM (geometries=geojson). null s'il n'y a pas de route, si le tracé
 * est invalide, ou si OSRM a dû raccrocher le départ ou l'arrivée à une route lointaine (cas du désert :
 * les deux points sont ramenés sur le même sentier à des dizaines de km, la « route » fait 0 m).
 */
export function lireItineraireOsrm(json: unknown): PointGps[] | null {
  const route = lireRouteOsrm(json);
  if (!route || route.ecarts?.some(ecartTropGrand)) return null;
  return route.trace;
}

const radians = (deg: number) => (deg * Math.PI) / 180;
const degres = (rad: number) => (rad * 180) / Math.PI;

/** Point à la fraction f du grand cercle entre a et b (angle central delta, en radians). */
function pointGrandCercle(a: PointGps, b: PointGps, delta: number, f: number): PointGps {
  const sinDelta = Math.sin(delta);
  if (sinDelta < 1e-12) {
    // Points antipodaux : grand cercle indéterminé, on interpole les coordonnées.
    return { lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + (b.lon - a.lon) * f };
  }
  const ka = Math.sin((1 - f) * delta) / sinDelta;
  const kb = Math.sin(f * delta) / sinDelta;
  const [la, oa, lb, ob] = [radians(a.lat), radians(a.lon), radians(b.lat), radians(b.lon)];
  const x = ka * Math.cos(la) * Math.cos(oa) + kb * Math.cos(lb) * Math.cos(ob);
  const y = ka * Math.cos(la) * Math.sin(oa) + kb * Math.cos(lb) * Math.sin(ob);
  const z = ka * Math.sin(la) + kb * Math.sin(lb);
  return { lat: degres(Math.atan2(z, Math.hypot(x, y))), lon: degres(Math.atan2(y, x)) };
}

/** Longueur d'une polyligne, en mètres (somme des distances de haversine). */
export function longueurMetres(points: readonly PointGps[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += distanceMetres(points[i - 1], points[i]);
  return total;
}

/**
 * Ligne à vol d'oiseau (grand cercle) avec des points intermédiaires réguliers tous les pasM mètres environ
 * (plafonnés à MAX_POINTS_VOL_OISEAU), départ et arrivée inclus.
 */
export function volOiseau(depart: PointGps, arrivee: PointGps, pasM = PAS_VOL_OISEAU_M): PointGps[] {
  if (!Number.isFinite(pasM) || pasM <= 0) throw new RangeError("Le pas doit être strictement positif.");
  const distanceM = distanceMetres(depart, arrivee);
  const delta = distanceM / RAYON_TERRE_M;
  const segments = Math.min(MAX_POINTS_VOL_OISEAU - 1, Math.max(1, Math.ceil(distanceM / pasM)));
  const points: PointGps[] = [{ lat: depart.lat, lon: depart.lon }];
  for (let i = 1; i < segments; i++) points.push(pointGrandCercle(depart, arrivee, delta, i / segments));
  points.push({ lat: arrivee.lat, lon: arrivee.lon });
  return points;
}

/** Au plus max éléments répartis régulièrement, en gardant le premier et le dernier. */
export function echantillonner<T>(points: readonly T[], max: number): T[] {
  const borne = Math.floor(max);
  if (Number.isNaN(borne) || borne < 2) throw new RangeError("Il faut garder au moins deux points.");
  if (points.length <= borne) return [...points];
  const pas = (points.length - 1) / (borne - 1);
  return Array.from({ length: borne }, (_, i) => points[Math.round(i * pas)]);
}

const NOMBRE = String.raw`-?\d{1,3}(?:\.\d{1,20})?`;
const MOTIF_POINT = new RegExp(String.raw`^(${NOMBRE}),(${NOMBRE})$`);

/** Paramètre d'URL « lat,lon » (nombres décimaux stricts), validé ; null sinon. */
export function lirePointParam(valeur: string | null): PointGps | null {
  const m = valeur === null ? null : MOTIF_POINT.exec(valeur);
  if (!m) return null;
  const point = { lat: Number(m[1]), lon: Number(m[2]) };
  return estPointGps(point) ? point : null;
}
