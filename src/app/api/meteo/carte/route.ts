import type { NextRequest } from "next/server";
import { obtenirGrilleMeteo } from "@/lib/data/meteo-carte";
import { calculerGrille, lireBornes } from "@/lib/domain/meteo-carte";

/**
 * Météo réelle sur la vue de la carte : GET /api/meteo/carte?nord=&sud=&est=&ouest=
 * La grille est recalculée ici (plafonnée) : le navigateur ne choisit jamais les points demandés à Open-Meteo.
 */
export async function GET(request: NextRequest) {
  const p = request.nextUrl.searchParams;
  const bornes = lireBornes({ nord: p.get("nord"), sud: p.get("sud"), est: p.get("est"), ouest: p.get("ouest") });
  if (!bornes) return Response.json({ erreur: "Vue de carte invalide." }, { status: 400 });
  const grille = calculerGrille(bornes);
  if (!grille) return Response.json({ erreur: "Zone trop grande : zoome pour afficher la météo." }, { status: 422 });
  const meteo = await obtenirGrilleMeteo(grille, { url: process.env.METEO_URL });
  return Response.json(meteo, { headers: { "Cache-Control": "private, max-age=60" } });
}
