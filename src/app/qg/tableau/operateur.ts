import { useSyncExternalStore } from "react";
import { BORNES_ENVOI } from "@/lib/domain/qg-contrat";

/** Nom de l'opérateur du QG, mémorisé sur cet écran : un libellé qui signe les prises en charge, pas une authentification. */
export const CLE_OPERATEUR = "qg-operateur";

const abonnes = new Set<() => void>();
/** Repli quand le stockage est refusé (navigation privée) : le nom vaut pour cette page seulement. */
let nomEnMemoire = "";

function sAbonner(rappel: () => void) {
  abonnes.add(rappel);
  globalThis.addEventListener("storage", rappel);
  return () => {
    abonnes.delete(rappel);
    globalThis.removeEventListener("storage", rappel);
  };
}

export function lireOperateur(): string {
  try {
    return localStorage.getItem(CLE_OPERATEUR) ?? "";
  } catch {
    return nomEnMemoire;
  }
}

/** Nom nettoyé (espaces, longueur bornée comme côté serveur) ; vide = pas encore renseigné. */
export function nettoyerOperateur(nom: string): string {
  return nom.trim().slice(0, BORNES_ENVOI.operateurMax);
}

export function ecrireOperateur(nom: string) {
  const propre = nettoyerOperateur(nom);
  try {
    if (propre === "") localStorage.removeItem(CLE_OPERATEUR);
    else localStorage.setItem(CLE_OPERATEUR, propre);
  } catch {
    nomEnMemoire = propre;
  }
  for (const rappel of abonnes) rappel();
}

/** Nom de l'opérateur ; vide au rendu serveur, qui ne connaît pas le stockage de l'écran. */
export function useOperateur(): string {
  return useSyncExternalStore(sAbonner, lireOperateur, () => "");
}
