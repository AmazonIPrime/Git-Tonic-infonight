"use client";

import dynamic from "next/dynamic";

/**
 * Carte réutilisable par toutes les pages (accueil, trajet, QG...). Le moteur (MapLibre, WebGL) ne tourne que
 * dans le navigateur : la carte n'est donc rendue que côté client.
 */
export const Carte = dynamic(() => import("./carte-maplibre"), {
  ssr: false,
  loading: () => <p className="grid h-full min-h-[60vh] w-full place-items-center rounded-2xl border border-ligne bg-creux text-encre-2">Chargement de la carte…</p>,
});

export type { ProprietesCarte, TraceCarte } from "./types";
