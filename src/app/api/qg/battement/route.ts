import { enregistrerBattements } from "@/lib/data/qg";
import type { ReponseEnvoi } from "@/lib/domain/qg-contrat";
import { validerRequeteBattement } from "@/lib/domain/qg-validation";
import { formeInvalide, lireCorpsJson } from "../corps";

/**
 * POST /api/qg/battement : le téléphone de l'explorateur vide sa file de battements (1 à 50 par envoi).
 * Chaque id est accepté (enregistré ou déjà connu) ou refusé (contenu invalide : le téléphone le jette).
 */
export async function POST(request: Request) {
  const recu = new Date();
  const lu = await lireCorpsJson(request);
  if (!lu.ok) return lu.reponse;
  const tri = validerRequeteBattement(lu.corps, recu);
  if (tri === null) return formeInvalide();
  const enregistre = enregistrerBattements(tri.valides, recu);
  return Response.json({ acceptes: enregistre.acceptes, refuses: [...tri.refuses, ...enregistre.refuses] } satisfies ReponseEnvoi);
}
