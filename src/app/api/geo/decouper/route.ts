import { connection, type NextRequest } from "next/server";
import { recupererAltitudes } from "@/lib/data/elevation";
import { rechercherLieuxCouloir, type ResultatLieuxCouloir } from "@/lib/data/lieux-osm";
import { decouperTrajet, DETOUR_MAX_M, etapesDepuisDecoupage, journeesAuxEtapes } from "@/lib/domain/decoupage";
import {
  altitudesSurLaRoute,
  completerAltitudes,
  indicesEchantillon,
  lireEntreeDecoupage,
  MAX_CORPS_OCTETS,
  MAX_POINTS_ALTITUDE,
  routeJusqua,
} from "@/lib/domain/decoupage-entree";
import { MAX_ETAPES } from "@/lib/domain/etapes";
import type { PointTrajet } from "@/lib/domain/trajet";

/** Un lieu plus loin que la moitié du détour aller-retour toléré n'est jamais choisi : inutile de le chercher. */
const MARGE_COULOIR_M = DETOUR_MAX_M / 2 + 500;
const SOURCE_ITINERAIRE = "Découpage : durées de Tobler, altitudes Open-Meteo (Copernicus DEM), lieux © contributeurs OpenStreetMap";
const LIEUX_INDISPONIBLES = "Lieux indisponibles pour le moment : les arrêts sont des bivouacs au point de coupe.";

/** Corps JSON de la requête ; null s'il est illisible ou plus gros que MAX_CORPS_OCTETS (jamais lu en entier alors). */
async function lireCorps(request: NextRequest): Promise<unknown> {
  if (Number(request.headers.get("content-length")) > MAX_CORPS_OCTETS) return null;
  const texte = await request.text();
  if (texte.length > MAX_CORPS_OCTETS) return null;
  try {
    return JSON.parse(texte) as unknown;
  } catch {
    return null;
  }
}

/** Altitudes manquantes : relevées sur un échantillon de la route, interpolées entre deux relevés voisins. */
async function avecAltitudes(points: PointTrajet[]): Promise<PointTrajet[]> {
  if (!points.some((p) => p.altitude === null)) return points;
  const indices = indicesEchantillon(points.length, MAX_POINTS_ALTITUDE);
  const echantillon = indices.map((i) => points[i]);
  const obtenues = await recupererAltitudes(echantillon.filter((p) => p.altitude === null));
  return altitudesSurLaRoute(points, indices, completerAltitudes(echantillon, obtenues));
}

/** Lieux du couloir, ou null si la recherche échoue ou ne couvre rien (OSM injoignable). */
async function chercherLieux(route: Parameters<typeof rechercherLieuxCouloir>[0]): Promise<ResultatLieuxCouloir | null> {
  try {
    const resultat = await rechercherLieuxCouloir(route, MARGE_COULOIR_M);
    return resultat.tuiles > 0 && resultat.tuilesNonChargees === resultat.tuiles ? null : resultat;
  } catch (erreur) {
    console.error("Lieux du couloir en échec", erreur);
    return null;
  }
}

/** Pourquoi les lieux manquent ou sont partiels ; null si rien à dire ou si aucun arrêt n'est à placer. */
function avertissementLieux(lieux: ResultatLieuxCouloir | null, aDesArrets: boolean): string | null {
  if (!aDesArrets) return null;
  return lieux === null ? LIEUX_INDISPONIBLES : lieux.message;
}

/**
 * Découpe un trajet en journées de marche et propose un lieu réel pour chaque arrêt :
 * POST /api/geo/decouper { points: [{ lat, lon, altitude? }], maxHeuresParJour? }
 * Altitudes manquantes : demandées à Open-Meteo sur un échantillon de la route. Lieux : OpenStreetMap (Overpass).
 * Réponse : { journees, etapes, avertissement, source } ; sans lieu connu, des bivouacs « Bivouac, km n ».
 */
export async function POST(request: NextRequest) {
  await connection();
  const entree = lireEntreeDecoupage(await lireCorps(request));
  if (!entree) return Response.json({ erreur: "Trajet invalide." }, { status: 400 });

  const points = await avecAltitudes(entree.points);
  const decoupage = decouperTrajet(points, { maxHeuresParJour: entree.maxHeuresParJour });
  // Un trajet d'une journée n'a aucun arrêt à placer : pas de requête vers OpenStreetMap. Au-delà de MAX_ETAPES
  // arrêts, la suite du trajet n'a pas d'arrêt non plus : on ne charge pas ses lieux.
  const arrets = decoupage.coupes.slice(0, MAX_ETAPES);
  const finRechercheM = arrets.at(-1)?.fenetreM[1] ?? 0;
  const lieux = arrets.length > 0 ? await chercherLieux(routeJusqua(points, finRechercheM)) : null;
  const propose = etapesDepuisDecoupage(decoupage, lieux?.lieux ?? [], points);
  const avertissements = [
    propose.avertissement,
    avertissementLieux(lieux, arrets.length > 0),
    decoupage.altitudesIncompletes ? "Altitudes indisponibles sur une partie du trajet : durées calculées sans dénivelé sur ces tronçons." : null,
  ].filter((a): a is string => typeof a === "string");
  return Response.json({
    journees: journeesAuxEtapes(decoupage, propose.etapes, points),
    etapes: propose.etapes,
    avertissement: avertissements.length > 0 ? avertissements.join(" ") : null,
    source: SOURCE_ITINERAIRE,
  });
}
