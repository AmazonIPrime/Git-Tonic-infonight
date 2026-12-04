"use client";

import { useCallback, useEffect, useReducer } from "react";
import { DUREE_NOTIFICATION_MS, empiler, FILE_VIDE, retirer, type EntreeNotification, type EtatFile, type NotificationTrajet } from "./file";

type Action = { type: "empiler"; entrees: readonly EntreeNotification[] } | { type: "retirer"; id: number };

function reduire(etat: EtatFile, action: Action): EtatFile {
  if (action.type === "retirer") return retirer(etat, action.id);
  return action.entrees.reduce(empiler, etat);
}

export type FileNotifications = {
  /** La notification à l'écran, null s'il n'y en a pas. */
  courante: NotificationTrajet | null;
  /** Nombre de notifications qui attendent derrière. */
  enAttente: number;
  ajouter: (entrees: readonly EntreeNotification[]) => void;
  fermer: (id: number) => void;
};

/** File de notifications avec disparition automatique de celle qui est affichée (~6 s). */
export function useFileNotifications(dureeMs: number = DUREE_NOTIFICATION_MS): FileNotifications {
  const [etat, envoyer] = useReducer(reduire, FILE_VIDE);
  const id = etat.courante?.id ?? null;
  useEffect(() => {
    if (id === null) return;
    const minuterie = setTimeout(() => envoyer({ type: "retirer", id }), dureeMs);
    return () => clearTimeout(minuterie);
  }, [id, dureeMs]);
  const ajouter = useCallback((entrees: readonly EntreeNotification[]) => {
    if (entrees.length > 0) envoyer({ type: "empiler", entrees });
  }, []);
  const fermer = useCallback((cible: number) => envoyer({ type: "retirer", id: cible }), []);
  return { courante: etat.courante, enAttente: etat.attente.length, ajouter, fermer };
}
