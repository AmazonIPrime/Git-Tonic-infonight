/** Appel du serveur de l'appli pour un itinéraire (URL relative) : réponse vérifiée, ou un message clair. */
import { surUneExtremite } from "@/lib/domain/etapes";
import type { PointGps } from "@/lib/domain/trajet";
import { lireReponseItineraire, urlItineraire, type EtapePassage, type ReponseItineraire } from "./etapes";

/** Réponse du serveur et étapes réellement suivies (celles posées sur le départ ou l'arrivée sont déjà atteintes). */
export type ItineraireRecu = ReponseItineraire & { etapes: EtapePassage[] };

/** Demande l'itinéraire de `de` à `a` par les étapes ; un message sinon, jamais de tracé inventé. */
export async function demanderItineraire(de: PointGps, a: PointGps, etapes: readonly EtapePassage[] = []): Promise<ItineraireRecu | string> {
  // Même règle que le serveur : une étape à moins de 10 m du départ ou de l'arrivée est écartée.
  const suivies = etapes.filter((e) => !surUneExtremite(e, de, a));
  try {
    const reponse = await fetch(urlItineraire(de, a, suivies));
    const lu = reponse.ok ? lireReponseItineraire(await reponse.json()) : null;
    if (lu) return { ...lu, etapes: suivies };
    return reponse.status === 400 ? "Départ ou arrivée invalide." : "Itinéraire indisponible pour le moment. Réessaie dans un instant.";
  } catch {
    return "Pas de réseau : itinéraire impossible à calculer.";
  }
}
