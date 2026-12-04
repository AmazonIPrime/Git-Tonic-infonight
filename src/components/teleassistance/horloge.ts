import { useSyncExternalStore } from "react";

/** Pas de l'horloge affichée (« il y a 2 min », « jusqu'à 06:00 ») : 30 s suffisent. */
export const PAS_HORLOGE_MS = 30_000;

function sAbonner(rappel: () => void) {
  const intervalle = setInterval(rappel, PAS_HORLOGE_MS);
  return () => clearInterval(intervalle);
}

/** Heure arrondie au pas : stable entre deux lectures, comme l'exige useSyncExternalStore. */
function lire(): number {
  return Math.floor(Date.now() / PAS_HORLOGE_MS) * PAS_HORLOGE_MS;
}

/** Heure courante (ms) pour l'affichage, rafraîchie toutes les 30 s ; 0 au rendu serveur (rien à afficher). */
export function useHorloge(): number {
  return useSyncExternalStore(sAbonner, lire, () => 0);
}
