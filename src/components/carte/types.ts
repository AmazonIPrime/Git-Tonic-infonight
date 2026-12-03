import type { ReactNode } from "react";
import type { Lieu } from "@/lib/data/trajet";
import type { PointGps } from "@/lib/domain/trajet";

export type TraceCarte = { id: number | string; points: readonly PointGps[]; couleur?: string };

export type ProprietesCarte = {
  /** Position GPS réelle de l'explorateur, null si inconnue. */
  position?: PointGps | null;
  /** Points du trajet en cours de saisie, reliés à l'encre. */
  points?: readonly PointGps[];
  /** Lieux enregistrés (camp, hélisurfaces, repères). */
  lieux?: readonly Lieu[];
  /** Trajets déjà enregistrés, en gris. */
  traces?: readonly TraceCarte[];
  surClic?: (p: PointGps) => void;
  /** Recentre la carte quand cette valeur change. */
  centrerSur?: PointGps | null;
  /** Affiche les couches météo en direct (Open-Meteo, via /api/meteo/carte) sur la zone visible. */
  meteo?: boolean;
  /** Bouton rond « Me localiser » sur la carte (absent si non fourni). */
  surLocaliser?: () => void;
  localisationEnCours?: boolean;
  /** Classes du conteneur (taille, marges) ; par défaut 60 % de la hauteur d'écran. */
  classeConteneur?: string;
  /** Contenu du panneau d'infos : feuille en bas sur mobile, panneau latéral sur grand écran. */
  panneau?: ReactNode;
  titrePanneau?: string;
};
