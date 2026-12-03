import { useSyncExternalStore } from "react";

/** Choix oui/non mémorisé sur ce téléphone (localStorage), suivi par tous les composants qui le lisent. */
export type ChoixMemorise = {
  sAbonner: (rappel: () => void) => () => void;
  lire: () => boolean;
  ecrire: (actif: boolean) => void;
};

/** Crée le choix stocké sous `cle` (valeur « oui » quand il est actif). */
export function creerChoixMemorise(cle: string): ChoixMemorise {
  const abonnes = new Set<() => void>();
  /** Repli quand le stockage est refusé (navigation privée) : le choix vaut pour cette page seulement. */
  let choixEnMemoire = false;

  function sAbonner(rappel: () => void) {
    abonnes.add(rappel);
    globalThis.addEventListener("storage", rappel);
    return () => {
      abonnes.delete(rappel);
      globalThis.removeEventListener("storage", rappel);
    };
  }

  function lire(): boolean {
    try {
      return localStorage.getItem(cle) === "oui";
    } catch {
      return choixEnMemoire;
    }
  }

  function ecrire(actif: boolean) {
    try {
      if (actif) localStorage.setItem(cle, "oui");
      else localStorage.removeItem(cle);
    } catch {
      choixEnMemoire = actif;
    }
    for (const rappel of abonnes) rappel();
  }

  return { sAbonner, lire, ecrire };
}

/** Valeur du choix ; « non » au rendu serveur, qui ne connaît pas le stockage du téléphone. */
export function useChoixMemorise(choix: ChoixMemorise): boolean {
  return useSyncExternalStore(choix.sAbonner, choix.lire, () => false);
}
