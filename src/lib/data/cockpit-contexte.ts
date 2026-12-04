import { listerConstantes } from "@/lib/data/sante";
import { alertesRobotsActives } from "@/lib/data/sante-robots";
import { listerProtocoles } from "@/lib/data/protocoles";
import { listerTrajets } from "@/lib/data/trajet";
import type { ProtocoleSuivi, TrajetSuivant } from "@/lib/domain/cockpit-synthese";
import type { ConstantesDatees } from "@/lib/domain/sante";
import type { AlerteRobot } from "@/lib/domain/sante-robots";
import { resumerTrajet } from "@/lib/domain/trajet";

/** Ce que le cockpit lit en base en plus de la météo : tout est réel (saisies, signalements, trajets enregistrés). */
export type ContexteCockpit = {
  robots: AlerteRobot[];
  protocoles: ProtocoleSuivi[];
  constantes: ConstantesDatees | undefined;
  trajet: TrajetSuivant | null;
};

/** Le dernier trajet enregistré (la base n'a pas de date de départ prévue) avec sa distance et sa durée estimées. */
function dernierTrajet(): TrajetSuivant | null {
  const t = listerTrajets()[0];
  if (!t) return null;
  const cree = new Date(t.creeLe);
  const r = resumerTrajet(t.points, Number.isNaN(cree.getTime()) ? new Date() : cree);
  return { id: t.id, nom: t.nom, creeLe: t.creeLe, distanceM: r.distanceM, dureeH: r.dureeH };
}

export function lireContexteCockpit(maintenant: Date): ContexteCockpit {
  return {
    robots: alertesRobotsActives(maintenant),
    protocoles: listerProtocoles().filter((p) => !p.archive),
    constantes: listerConstantes(1)[0],
    trajet: dernierTrajet(),
  };
}
