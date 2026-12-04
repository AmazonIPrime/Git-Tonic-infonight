"use client";

import { useMemo } from "react";
import { mailleTouchee } from "@/components/carte/mailles";
import { useMeteoVue } from "@/components/carte/meteo-vue";
import type { GrilleMeteo } from "@/lib/data/meteo-carte";
import { NIVEAUX_CHALEUR, niveauChaleur, PAS_GRILLE, type Bornes } from "@/lib/domain/meteo-carte";
import type { PointGps } from "@/lib/domain/trajet";
import type { ChaleurPosition } from "./declencheurs";

/** Maille météo la plus fine (0,1°, environ 11 km) : une seule maille est demandée, celle de la position. */
const PAS = PAS_GRILLE[0];
/** Marge qui garde les bornes strictement à l'intérieur de la maille (une borne pile sur la limite en demanderait deux). */
const MARGE = PAS / 10;

/** Rang de la maille qui contient la position, « lat,lon » : identique tant qu'on reste dans la même maille. */
export function cleDeLaMaille(p: PointGps): string {
  return `${Math.floor(p.lat / PAS)},${Math.floor(p.lon / PAS)}`;
}

/** Bornes de la maille de cette clé, sans toucher les limites de la maille voisine. */
export function bornesDeLaMaille(cle: string): Bornes {
  const [i, j] = cle.split(",").map(Number);
  const sud = i * PAS;
  const ouest = j * PAS;
  return { sud: sud + MARGE, nord: sud + PAS - MARGE, ouest: ouest + MARGE, est: ouest + PAS - MARGE };
}

/** Chaleur de la maille réelle (Open-Meteo, déjà branchée sur la carte) qui contient la position ; null sans donnée. */
export function chaleurDe(grille: Pick<GrilleMeteo, "pas" | "points"> | null, position: PointGps | null): ChaleurPosition | null {
  if (grille === null || position === null) return null;
  const maille = mailleTouchee(grille.points, grille.pas, position);
  if (maille === null) return null;
  const niveau = niveauChaleur(maille);
  return { niveau, libelle: NIVEAUX_CHALEUR[niveau], temperatureC: maille.temperature };
}

/**
 * Chaleur sous l'explorateur, lue par le même service que les couches de la carte (/api/meteo/carte, mis en cache côté
 * serveur). Une seule maille est demandée, et seulement quand on en change.
 */
export function useChaleurPosition(position: PointGps | null, actif: boolean): ChaleurPosition | null {
  const cle = position === null ? null : cleDeLaMaille(position);
  const bornes = useMemo(() => (cle === null ? null : bornesDeLaMaille(cle)), [cle]);
  const meteo = useMeteoVue(bornes, actif && bornes !== null);
  return actif ? chaleurDe(meteo.grille, position) : null;
}
