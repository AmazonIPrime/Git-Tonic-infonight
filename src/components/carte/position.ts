"use client";

import { useCallback, useState } from "react";
import type { PointGps } from "@/lib/domain/trajet";

export type EtatPosition = {
  position: PointGps | null;
  /** Précision annoncée par le téléphone, en mètres. */
  precisionM: number | null;
  /** Heure de la mesure : on affiche toujours l'âge de la dernière position réelle. */
  mesureeLe: Date | null;
  erreur: string | null;
  enCours: boolean;
};

const MESSAGES: Record<number, string> = {
  1: "Localisation refusée : autorise-la dans le navigateur.",
  2: "Position indisponible (pas de signal GPS).",
  3: "Le GPS met trop de temps à répondre.",
};

/** Position réelle via l'API de géolocalisation du navigateur (HTTPS obligatoire, sauf localhost). */
export function usePosition() {
  const [etat, setEtat] = useState<EtatPosition>({ position: null, precisionM: null, mesureeLe: null, erreur: null, enCours: false });

  const localiser = useCallback(() => {
    if (!("geolocation" in navigator)) {
      setEtat((e) => ({ ...e, erreur: "Ce navigateur ne donne pas accès au GPS." }));
      return;
    }
    setEtat((e) => ({ ...e, enCours: true, erreur: null }));
    navigator.geolocation.getCurrentPosition(
      (p) =>
        setEtat({
          position: { lat: p.coords.latitude, lon: p.coords.longitude },
          precisionM: p.coords.accuracy,
          mesureeLe: new Date(p.timestamp),
          erreur: null,
          enCours: false,
        }),
      (err) => setEtat((e) => ({ ...e, enCours: false, erreur: MESSAGES[err.code] ?? err.message })),
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 },
    );
  }, []);

  return { ...etat, localiser };
}
