"use client";

import { useEffect, useRef, useState } from "react";
import type { GrilleMeteo } from "@/lib/data/meteo-carte";
import { calculerGrille, type Bornes } from "@/lib/domain/meteo-carte";

export type EtatMeteo = "attente" | "chargement" | "ok" | "trop-large" | "hors-ligne" | "erreur";

export type MeteoVue = {
  etat: EtatMeteo;
  /** Dernière grille réelle reçue, gardée telle quelle si le réseau tombe ensuite. */
  grille: GrilleMeteo | null;
};

/** Laisse la carte s'immobiliser avant d'interroger le serveur. */
export const ATTENTE_MS = 500;

const arrondi = (v: number) => v.toFixed(4);

export function requeteMeteo(b: Bornes): string {
  const params = new URLSearchParams({ nord: arrondi(b.nord), sud: arrondi(b.sud), est: arrondi(b.est), ouest: arrondi(b.ouest) });
  return `/api/meteo/carte?${params.toString()}`;
}

/**
 * Marges essayées autour de la vue, de la plus large à aucune : 50 % plus large et plus haute que la vue
 * (un quart de chaque côté), puis moins. On garde la plus large qui ne grossit pas les mailles : le serveur plafonne
 * le nombre de points par demande (quota Open-Meteo), une zone trop grande espacerait les étiquettes.
 */
export const MARGES_ZONE = [0.25, 0.125, 0] as const;
/** Écart de zoom au-delà duquel on redemande (la finesse des mailles change). */
export const ECART_ZOOM = 1;
/** Latitudes extrêmes de la carte (monde borné) : rien n'est demandé au-delà. */
const LAT_MAX = 85;

export type ZoneMeteo = { bornes: Bornes; zoom: number };

function elargir(vue: Bornes, marge: number): Bornes {
  const dx = (vue.est - vue.ouest) * marge;
  const dy = (vue.nord - vue.sud) * marge;
  return {
    nord: Math.min(LAT_MAX, vue.nord + dy),
    sud: Math.max(-LAT_MAX, vue.sud - dy),
    est: Math.min(180, vue.est + dx),
    ouest: Math.max(-180, vue.ouest - dx),
  };
}

/** Zone demandée autour de la vue : plus large qu'elle quand les mailles restent aussi fines, dans les limites du monde. */
export function zoneDemandee(vue: Bornes): Bornes {
  const pasVue = calculerGrille(elargir(vue, 0))?.pas;
  const marge = MARGES_ZONE.find((m) => calculerGrille(elargir(vue, m))?.pas === pasVue) ?? 0;
  return elargir(vue, marge);
}

/**
 * Faut-il redemander la météo ? Oui la première fois, quand la vue sort de la zone déjà demandée, ou quand le zoom
 * a changé de plus d'un niveau. Glisser dans la zone, ou le suivi GPS, ne redemande rien.
 */
export function doitRedemander(zone: ZoneMeteo | null, vue: Bornes, zoom: number): boolean {
  if (!zone) return true;
  const z = zone.bornes;
  const dedans = vue.nord <= z.nord && vue.sud >= z.sud && vue.est <= z.est && vue.ouest >= z.ouest;
  return !dedans || Math.abs(zoom - zone.zoom) > ECART_ZOOM;
}

/** Météo réelle de la zone demandée, après une courte attente (la carte s'immobilise) ; l'ancienne grille reste affichée jusqu'à la nouvelle. */
export function useMeteoVue(bornes: Bornes | null, actif: boolean): MeteoVue {
  const [meteo, setMeteo] = useState<MeteoVue>({ etat: "attente", grille: null });
  const derniere = useRef<string | null>(null);

  useEffect(() => {
    if (!actif || !bornes) return;
    const url = requeteMeteo(bornes);
    if (url === derniere.current) return;
    const controleur = new AbortController();
    const minuterie = setTimeout(async () => {
      setMeteo((m) => ({ ...m, etat: "chargement" }));
      try {
        const reponse = await fetch(url, { signal: controleur.signal });
        if (reponse.status === 422) {
          // Zone trop large : on efface la grille (sinon les anciennes mailles restent étalées
          // sur la carte) et on réarme le cache pour re-télécharger en re-zoomant.
          derniere.current = null;
          setMeteo({ etat: "trop-large", grille: null });
          return;
        }
        if (!reponse.ok) {
          setMeteo((m) => ({ ...m, etat: "erreur" }));
          return;
        }
        const grille = (await reponse.json()) as GrilleMeteo;
        derniere.current = url;
        setMeteo({ etat: grille.enDirect ? "ok" : "hors-ligne", grille });
      } catch {
        if (!controleur.signal.aborted) setMeteo((m) => ({ ...m, etat: "hors-ligne" }));
      }
    }, ATTENTE_MS);
    return () => {
      clearTimeout(minuterie);
      controleur.abort();
    };
  }, [actif, bornes]);

  return meteo;
}
