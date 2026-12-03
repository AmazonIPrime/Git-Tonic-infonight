import type { Lieu } from "@/lib/data/trajet";
import type { PointGps } from "@/lib/domain/trajet";

export type TraceCarte = { id: number | string; points: readonly PointGps[]; couleur?: string };

export type ProprietesCarte = {
  /** Position GPS réelle de l'explorateur, null si inconnue. */
  position?: PointGps | null;
  /** Points du trajet en cours de saisie, reliés en rouge. */
  points?: readonly PointGps[];
  /** Lieux enregistrés (camp, hélisurfaces, repères). */
  lieux?: readonly Lieu[];
  /** Trajets déjà enregistrés, en gris. */
  traces?: readonly TraceCarte[];
  surClic?: (p: PointGps) => void;
  /** Recentre la carte quand cette valeur change. */
  centrerSur?: PointGps | null;
};
