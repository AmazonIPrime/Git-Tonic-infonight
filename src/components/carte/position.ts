"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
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
const SANS_GPS = "Ce navigateur ne donne pas accès au GPS.";
/** Le navigateur refuse le GPS hors HTTPS (sauf localhost), quoi que fasse l'appli. */
const NON_SECURISE = "Le GPS n'est disponible qu'en connexion sécurisée (adresse en https).";
const OPTIONS: PositionOptions = { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 };

/** Raison pour laquelle le GPS est inaccessible, ou null s'il l'est. */
function obstacleGps(): string | null {
  if (window.isSecureContext === false) return NON_SECURISE;
  return "geolocation" in navigator ? null : SANS_GPS;
}

const versEtat = (p: GeolocationPosition): Omit<EtatPosition, "enCours"> => ({
  position: { lat: p.coords.latitude, lon: p.coords.longitude },
  precisionM: p.coords.accuracy,
  mesureeLe: new Date(p.timestamp),
  erreur: null,
});

const messageErreur = (err: GeolocationPositionError) => MESSAGES[err.code] ?? err.message;

/** Position réelle via l'API de géolocalisation du navigateur, relevée une fois à la demande. */
export function usePosition() {
  const [etat, setEtat] = useState<EtatPosition>({ position: null, precisionM: null, mesureeLe: null, erreur: null, enCours: false });

  const localiser = useCallback(() => {
    const obstacle = obstacleGps();
    if (obstacle) {
      setEtat((e) => ({ ...e, erreur: obstacle }));
      return;
    }
    setEtat((e) => ({ ...e, enCours: true, erreur: null }));
    navigator.geolocation.getCurrentPosition(
      (p) => setEtat({ ...versEtat(p), enCours: false }),
      (err) => setEtat((e) => ({ ...e, enCours: false, erreur: messageErreur(err) })),
      OPTIONS,
    );
  }, []);

  return { ...etat, localiser };
}

const sansAbonnement = () => () => {};

type Releve = Omit<EtatPosition, "enCours">;
const AUCUN: Releve = { position: null, precisionM: null, mesureeLe: null, erreur: null };

/**
 * Position suivie en continu (watchPosition, haute précision) tant que `actif` : la carte avance avec l'explorateur.
 * En cas de perte du signal, la dernière position réelle reste affichée avec son heure. `relancer` redemande l'accès
 * (après un refus corrigé dans les réglages, par exemple).
 */
export function useSuiviPosition(actif = true): EtatPosition & { relancer: () => void } {
  const [releve, setReleve] = useState<Releve>(AUCUN);
  const [essai, setEssai] = useState(0);
  // Lu après l'hydratation seulement : ce hook sert aussi dans des composants rendus côté serveur.
  const obstacle = useSyncExternalStore(sansAbonnement, obstacleGps, () => null);

  useEffect(() => {
    if (!actif || obstacle) return;
    const gps = navigator.geolocation;
    let actuel = true;
    const id = gps.watchPosition(
      (p) => setReleve(versEtat(p)),
      (err) => setReleve((r) => ({ ...r, erreur: messageErreur(err) })),
      OPTIONS,
    );
    // Premier relevé demandé à part : un suivi relancé (remontage, relance) peut attendre que le téléphone bouge
    // avant de répondre. Ses erreurs sont laissées au suivi, qui les signale déjà.
    gps.getCurrentPosition(
      (p) => {
        if (actuel) setReleve((r) => (r.mesureeLe && r.mesureeLe.getTime() >= p.timestamp ? r : versEtat(p)));
      },
      () => {},
      OPTIONS,
    );
    return () => {
      actuel = false;
      gps.clearWatch(id);
    };
  }, [actif, obstacle, essai]);

  const relancer = useCallback(() => {
    setReleve((r) => ({ ...r, erreur: null }));
    setEssai((n) => n + 1);
  }, []);

  const erreur = obstacle ?? releve.erreur;
  // En cours : actif, sans mesure ni erreur (premier relevé attendu, ou relance après une erreur).
  const enCours = actif && erreur === null && releve.mesureeLe === null;
  return { ...releve, erreur, enCours, relancer };
}
