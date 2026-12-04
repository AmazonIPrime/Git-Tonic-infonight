"use client";

import { useEffect, useRef, useState } from "react";
import type { GrilleMeteo } from "@/lib/data/meteo-carte";
import type { Bornes } from "@/lib/domain/meteo-carte";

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

/** Météo réelle de la zone visible, redemandée quand la vue change (si `actif`). */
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
