"use client";

import { useEffect, useRef } from "react";
import type { Navigation } from "@/components/navigation-gps/use-navigation";
import type { EtapeNav } from "@/lib/domain/navigation";
import { useChaleurPosition } from "./chaleur";
import { detecter, instantane, type EtatRecalcul, type Instantane } from "./declencheurs";
import type { NiveauNotification, NotificationTrajet } from "./file";
import { useFileNotifications } from "./use-file-notifications";

/** Vibrations courtes (ms) : l'urgence se sent plus que l'importance, une simple info reste silencieuse. */
export const VIBRATIONS_NOTIFICATION: Record<NiveauNotification, number[] | null> = {
  urgence: [200, 100, 200],
  important: [120],
  info: null,
};

export type OptionsNotificationsTrajet = {
  nav: Navigation;
  recalcul: EtatRecalcul;
  restantes: readonly EtapeNav[];
  actif: boolean;
};

/** Vibre à l'apparition d'une notification, sauf si la navigation a déjà vibré pour ce même événement. */
function useVibration(courante: NotificationTrajet | null) {
  const id = courante?.id ?? null;
  const niveau = courante?.niveau ?? null;
  // Sans notification, rien à vibrer ; sinon, seulement ce que la navigation n'a pas déjà signalé.
  const dejaSignalee = courante === null || courante.dejaSignalee === true;
  useEffect(() => {
    if (id === null || niveau === null || dejaSignalee) return;
    const motif = VIBRATIONS_NOTIFICATION[niveau];
    if (motif !== null && typeof navigator !== "undefined" && typeof navigator.vibrate === "function") navigator.vibrate(motif);
  }, [id, niveau, dejaSignalee]);
}

/**
 * Notifications du trajet : compare chaque état de la navigation au précédent (detecter), range les événements dans la
 * file (priorité, une seule à l'écran, disparition seule), vibre brièvement. Tout reste dans l'appli : aucune
 * notification du système, aucune permission demandée.
 */
export function useNotificationsTrajet({ nav, recalcul, restantes, actif }: OptionsNotificationsTrajet) {
  const chaleur = useChaleurPosition(nav.gps.position, actif);
  const file = useFileNotifications();
  const precedent = useRef<Instantane | null>(null);
  const { ajouter } = file;
  const courant = instantane(nav, recalcul, restantes, chaleur);
  useEffect(() => {
    if (!actif) {
      precedent.current = null;
      return;
    }
    ajouter(detecter(precedent.current, courant));
    precedent.current = courant;
  });
  useVibration(file.courante);
  return { courante: file.courante, enAttente: file.enAttente, fermer: file.fermer };
}
