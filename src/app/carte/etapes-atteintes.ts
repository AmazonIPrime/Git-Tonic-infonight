/**
 * Étapes déjà atteintes pendant la navigation : celles qu'un recalcul ne renvoie plus au serveur. Fonctions pures,
 * appelées par useNavigationCarte à chaque relevé GPS réel.
 *
 * Une étape n'est dépassée que si les deux conditions sont réunies :
 * - un relevé SUR la route l'a dépassée (hors itinéraire, la position projetée peut sauter n'importe où plus loin,
 *   par exemple au bout d'une boucle qui revient près du départ : ces relevés ne font rien avancer) ;
 * - le GPS s'en est approché à moins de RAYON_ETAPE_M (ou de sa précision, si elle est pire et reste fiable), au
 *   point de l'étape ou à celui où la route la rejoint (OSRM accroche une étape au chemin le plus proche).
 * Dans le doute, l'étape reste à faire : jamais d'étape perdue sans que l'explorateur l'ait vue.
 */
import { cumulsMetres, placerSurRoute, pointLeLong, PRECISION_FIABLE_MAX_M, RAYON_ETAPE_M, type EtatSuivi } from "@/lib/domain/navigation";
import { distanceMetres, type PointGps } from "@/lib/domain/trajet";

export type EtapesAtteintes = {
  /** Tracé et étapes suivis : un nouvel itinéraire (recalcul, autre calcul) repart de zéro. */
  route: readonly PointGps[];
  etapes: readonly PointGps[];
  /** Point où la route rejoint chaque étape. */
  surLaRoute: readonly PointGps[];
  /** Le GPS est passé près de l'étape. */
  approchees: readonly boolean[];
  /** Index de la première étape pas encore dépassée par un relevé sur la route (figé hors itinéraire). */
  depasseesSurRoute: number;
  /** Dernier état de suivi pris en compte (un même état n'est jamais compté deux fois). */
  suivi: EtatSuivi | null;
};

export type ReleveEtapes = {
  suivi: EtatSuivi;
  /** Statut de navigation autre que « hors itinéraire » (il porte l'hystérésis de la sortie). */
  surRoute: boolean;
  /** Index de la prochaine étape d'après la position sur la route ; null après la dernière. */
  prochaine: number | null;
  position: PointGps;
  precisionM: number | null;
};

/**
 * Départ du suivi d'un tracé. `ignore` : l'état de suivi encore lu sur le tracé précédent, au premier rendu d'un tracé
 * recalculé (ses index d'étapes ne valent pas pour la nouvelle liste) ; on attend l'état calculé sur le nouveau tracé.
 */
export function suivreEtapes(route: readonly PointGps[], etapes: readonly PointGps[], ignore: EtatSuivi | null = null): EtapesAtteintes {
  let surLaRoute: readonly PointGps[] = etapes;
  if (route.length >= 2 && etapes.length > 0) {
    const cumuls = cumulsMetres(route);
    surLaRoute = placerSurRoute(route, etapes, cumuls).map((d) => pointLeLong(route, cumuls, d));
  }
  return { route, etapes, surLaRoute, approchees: etapes.map(() => false), depasseesSurRoute: 0, suivi: ignore };
}

/** Rayon d'approche : 25 m, élargi à la précision annoncée tant qu'elle reste fiable (relevé satellite, pas antenne). */
function rayonApproche(precisionM: number | null): number {
  const fiable = precisionM !== null && precisionM <= PRECISION_FIABLE_MAX_M;
  return Math.max(RAYON_ETAPE_M, fiable ? precisionM : 0);
}

/** Prend en compte un relevé ; renvoie le même objet s'il a déjà été compté. */
export function prendreEnCompte(e: EtapesAtteintes, r: ReleveEtapes): EtapesAtteintes {
  if (r.suivi === e.suivi) return e;
  const rayon = rayonApproche(r.precisionM);
  const approchees = e.approchees.map(
    (dejaVue, i) => dejaVue || Math.min(distanceMetres(r.position, e.etapes[i]), distanceMetres(r.position, e.surLaRoute[i])) <= rayon,
  );
  // Revenir en arrière sur la route (objet oublié) ne rend pas à faire une étape déjà dépassée.
  const depasseesSurRoute = r.surRoute ? Math.max(e.depasseesSurRoute, r.prochaine ?? e.etapes.length) : e.depasseesSurRoute;
  return { ...e, approchees, depasseesSurRoute, suivi: r.suivi };
}

/** Index de la première étape restante : dépassée sur la route ET approchée, sinon elle reste à faire. */
export function premiereRestante(e: EtapesAtteintes): number {
  const pasApprochee = e.approchees.indexOf(false);
  return Math.min(e.depasseesSurRoute, pasApprochee === -1 ? e.etapes.length : pasApprochee);
}
