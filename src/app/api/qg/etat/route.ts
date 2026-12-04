import { connection } from "next/server";
import { lireEtatConsolide } from "@/lib/data/qg-etat";

/**
 * GET /api/qg/etat : état consolidé de l'explorateur pour le tableau de bord du QG « Star Command »,
 * rappelé toutes les 15 s. Jamais mis en cache : une alerte doit apparaître au prochain appel.
 */
export async function GET() {
  await connection();
  const etat = await lireEtatConsolide();
  return Response.json(etat, { headers: { "Cache-Control": "no-store" } });
}
