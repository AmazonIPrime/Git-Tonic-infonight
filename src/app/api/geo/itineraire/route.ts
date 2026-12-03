import { connection, type NextRequest } from "next/server";
import { calculerItineraire, resumerItineraire } from "@/lib/data/geo";
import { lirePointParam } from "@/lib/domain/itineraire";

/**
 * Itinéraire entre deux points : GET /api/geo/itineraire?de=lat,lon&a=lat,lon
 * À pied quand un chemin existe, sinon à vol d'oiseau ; résumé avec altitudes réelles et durée de Tobler.
 */
export async function GET(request: NextRequest) {
  await connection();
  const p = request.nextUrl.searchParams;
  const depart = lirePointParam(p.get("de"));
  const arrivee = lirePointParam(p.get("a"));
  if (!depart || !arrivee) return Response.json({ erreur: "Départ ou arrivée invalide." }, { status: 400 });
  try {
    const itineraire = await calculerItineraire(depart, arrivee);
    const resume = await resumerItineraire(itineraire.points);
    return Response.json({ itineraire, resume }, { headers: { "Cache-Control": "private, max-age=300" } });
  } catch (erreur) {
    console.error("Itinéraire en échec", erreur);
    return Response.json({ erreur: "Itinéraire indisponible pour le moment." }, { status: 502 });
  }
}
