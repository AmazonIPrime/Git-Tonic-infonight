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
  /** Bouton rond « Me localiser » sur la carte (absent si non fourni, sauf suivi). */
  surLocaliser?: () => void;
  localisationEnCours?: boolean;
  /** Classes du conteneur (taille, marges) ; par défaut 60 % de la hauteur d'écran. */
  classeConteneur?: string;
  /** Contenu du panneau d'infos : feuille en bas sur mobile, panneau latéral sur grand écran. */
  panneau?: ReactNode;
  titrePanneau?: string;
  /** Ligne de la feuille fermée ; par défaut, le résumé météo (ou rien sans météo). */
  resumePanneau?: ReactNode;
  /** Ouvre la feuille quand cette valeur change (itinéraire calculé, trajet chargé). */
  ouvrirPanneau?: string | number | null;
  /** Itinéraire calculé, à l'accent avec un liseré. */
  itineraire?: readonly PointGps[];
  /** Pastilles A (départ) et B (arrivée). */
  depart?: PointGps | null;
  arrivee?: PointGps | null;
  /** Cercle de précision (mètres) autour de la position. */
  precisionM?: number | null;
  /** Suivi : la carte suit la position ; un glisser de l'utilisateur appelle surSuivi(false). */
  suivre?: boolean;
  surSuivi?: (suivre: boolean) => void;
  /** Cadre ces points (fitBounds) une fois, quand la valeur change (itinéraire calculé). */
  cadrer?: readonly PointGps[] | null;
  /** « mobiles » : seulement couches et recentrer ; zoom et plein écran restent masqués sous md de toute façon. */
  controles?: "complets" | "mobiles";
  /** Longueur CSS (ex. « 6rem ») réservée en bas pour la feuille : marge de la carte et position des contrôles. */
  decalageBas?: string;
};
