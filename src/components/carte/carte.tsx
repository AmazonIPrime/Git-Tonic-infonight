"use client";

import dynamic from "next/dynamic";

/**
 * Carte OpenStreetMap réutilisable par toutes les pages (cockpit, trajet, QG...).
 * Leaflet lit `window` dès son import : la carte n'est donc rendue que dans le navigateur.
 */
export const Carte = dynamic(() => import("./carte-leaflet"), {
  ssr: false,
  loading: () => <p className="grid h-full min-h-[60vh] w-full place-items-center rounded-2xl border border-ligne bg-creux text-encre-2">Chargement de la carte…</p>,
});

export type { ProprietesCarte, TraceCarte } from "./types";
