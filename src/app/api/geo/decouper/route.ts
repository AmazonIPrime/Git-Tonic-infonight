import { connection, type NextRequest } from "next/server";
import { recupererAltitudes } from "@/lib/data/elevation";
import { rechercherLieuxCouloir, type ResultatLieuxCouloir } from "@/lib/data/lieux-osm";
import { decouperTrajet, DETOUR_MAX_M, etapesDepuisDecoupage } from "@/lib/domain/decoupage";
import {
  completerAltitudes,
  echantillonner,
  lireEntreeDecoupage,
  MAX_POINTS_ALTITUDE,
} from "@/lib/domain/decoupage-entree";

/** Un lieu plus loin que la moitié du détour aller-retour toléré n'est jamais choisi : inutile de le chercher. */
const MARGE_COULOIR_M = DETOUR_MAX_M / 2 + 500;
const SOURCE_ITINERAIRE = "Découpage : durées de Tobler, altitudes Open-Meteo (Copernicus DEM), lieux © contributeurs OpenStreetMap";
const LIEUX_INDISPONIBLES = "Lieux indisponibles pour le moment : les arrêts sont des bivouacs au point de coupe.";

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
  const json: unknown = await request.json().catch(() => null);
  const entree = lireEntreeDecoupage(json);
  if (!entree) return Response.json({ erreur: "Trajet invalide." }, { status: 400 });

  let points = entree.points;
  if (points.some((p) => p.altitude === null)) {
    points = echantillonner(points, MAX_POINTS_ALTITUDE);
    const manquants = points.filter((p) => p.altitude === null);
    points = completerAltitudes(points, await recupererAltitudes(manquants));
  }
  const decoupage = decouperTrajet(points, { maxHeuresParJour: entree.maxHeuresParJour });
  // Un trajet d'une journée n'a aucun arrêt à placer : pas de requête vers OpenStreetMap.
  const lieux = decoupage.coupes.length > 0 ? await chercherLieux(points) : null;
  const propose = etapesDepuisDecoupage(decoupage, lieux?.lieux ?? [], points);
  const avertissements = [
    propose.avertissement,
    avertissementLieux(lieux, decoupage.coupes.length > 0),
    decoupage.altitudesIncompletes ? "Altitudes indisponibles sur une partie du trajet : durées calculées sans dénivelé sur ces tronçons." : null,
  ].filter((a): a is string => typeof a === "string");
  return Response.json({
    journees: decoupage.journees,
    etapes: propose.etapes,
    avertissement: avertissements.length > 0 ? avertissements.join(" ") : null,
    source: SOURCE_ITINERAIRE,
  });
}
