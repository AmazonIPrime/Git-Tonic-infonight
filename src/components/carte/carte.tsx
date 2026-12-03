"use client";

import dynamic from "next/dynamic";

/**
 * Carte OpenStreetMap réutilisable par toutes les pages (cockpit, trajet, QG...).
 * Leaflet lit `window` dès son import : la carte n'est donc rendue que dans le navigateur.
 */
export const Carte = dynamic(() => import("./carte-leaflet"), {
  ssr: false,
  loading: () => <p className="h-[60vh] w-full rounded border p-4">Chargement de la carte…</p>,
});

export type { ProprietesCarte, TraceCarte } from "./types";
