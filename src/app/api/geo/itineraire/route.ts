import { connection, type NextRequest } from "next/server";
import { calculerItineraire, resumerTroncons } from "@/lib/data/geo";
import { lireEtapes, surUneExtremite } from "@/lib/domain/etapes";
import { lirePointParam } from "@/lib/domain/itineraire";

/**
 * Itinéraire entre deux points, par des étapes facultatives :
 * GET /api/geo/itineraire?de=lat,lon&a=lat,lon[&etapes=lat,lon,nom|lat,lon,nom…]
 * Tronçon par tronçon, à pied quand un chemin existe, sinon à vol d'oiseau ; résumé total et par tronçon avec
 * altitudes réelles et durée de Tobler ; manœuvres OSRM pour la navigation quand tout le trajet est à pied.
 */
export async function GET(request: NextRequest) {
  await connection();
  const p = request.nextUrl.searchParams;
  const depart = lirePointParam(p.get("de"));
  const arrivee = lirePointParam(p.get("a"));
  if (!depart || !arrivee) return Response.json({ erreur: "Départ ou arrivée invalide." }, { status: 400 });
  const lues = lireEtapes(p.get("etapes"));
  if (!lues) return Response.json({ erreur: "Étapes invalides." }, { status: 400 });
  // Une étape à moins de 10 m du départ ou de l'arrivée est déjà atteinte (recalcul depuis la position pendant la
  // navigation) : on l'écarte au lieu de refuser, le tronçon serait nul.
  const etapes = lues.filter((e) => !surUneExtremite(e, depart, arrivee));
  try {
    const { itineraire, troncons, manoeuvres } = await calculerItineraire(depart, arrivee, etapes);
    const resumes = await resumerTroncons(troncons.map((t) => t.points));
    return Response.json(
      {
        itineraire,
        resume: resumes.resume,
        troncons: troncons.map((t, i) => ({ mode: t.mode, ...resumes.troncons[i] })),
        manoeuvres,
      },
      { headers: { "Cache-Control": "private, max-age=300" } },
    );
  } catch (erreur) {
    console.error("Itinéraire en échec", erreur);
    return Response.json({ erreur: "Itinéraire indisponible pour le moment." }, { status: 502 });
  }
}
