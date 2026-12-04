import { enregistrerEvenements } from "@/lib/data/qg";
import type { ReponseEnvoi } from "@/lib/domain/qg-contrat";
import { validerRequeteEvenement } from "@/lib/domain/qg-validation";
import { formeInvalide, lireCorpsJson } from "../corps";

/**
 * POST /api/qg/evenement : gestes et alertes de l'explorateur (check-in, SOS, chute, pause...), 1 à 20 par envoi,
 * traités par date d'origine croissante. Même réponse que les battements.
 */
export async function POST(request: Request) {
  const recu = new Date();
  const lu = await lireCorpsJson(request);
  if (!lu.ok) return lu.reponse;
  const tri = validerRequeteEvenement(lu.corps, recu);
  if (tri === null) return formeInvalide();
  const enregistre = enregistrerEvenements(tri.valides, recu);
  return Response.json({ acceptes: enregistre.acceptes, refuses: [...tri.refuses, ...enregistre.refuses] } satisfies ReponseEnvoi);
}
