import { useSyncExternalStore } from "react";

/**
 * Petit magasin partagé entre le composant global du layout et la page « Ce téléphone » (deux arbres distincts) :
 * lecture stable pour useSyncExternalStore, abonnés prévenus à chaque écriture.
 */
export type Magasin<T> = {
  sAbonner: (rappel: () => void) => () => void;
  lire: () => T;
  ecrire: (valeur: T) => void;
  /** Valeur au rendu serveur, qui ne connaît pas le téléphone. */
  initial: T;
};

/** Magasin en mémoire seulement (état des capteurs, échec du dernier envoi) : il repart de `initial` au rechargement. */
export function creerMagasinMemoire<T>(initial: T): Magasin<T> {
  const abonnes = new Set<() => void>();
  let valeur = initial;
  return {
    initial,
    sAbonner(rappel) {
      abonnes.add(rappel);
      return () => abonnes.delete(rappel);
    },
    lire: () => valeur,
    ecrire(nouvelle) {
      valeur = nouvelle;
      for (const rappel of abonnes) rappel();
    },
  };
}

/**
 * Magasin JSON gardé sur le téléphone (localStorage), suivi aussi entre onglets (événement storage). `analyser` reçoit
 * la valeur décodée (ou null) et rend une valeur sûre : une entrée abîmée ne casse rien. Stockage refusé (navigation
 * privée) : la valeur vaut pour cette page seulement.
 */
export function creerMagasinLocal<T>(cle: string, analyser: (brut: unknown) => T, initial: T): Magasin<T> {
  const abonnes = new Set<() => void>();
  let repli = initial;
  let brutConnu: string | null = null;
  let valeurConnue = initial;

  function decoder(brut: string | null): T {
    if (brut === null) return initial;
    try {
      return analyser(JSON.parse(brut));
    } catch {
      return initial;
    }
  }

  function lire(): T {
    let brut: string | null;
    try {
      brut = localStorage.getItem(cle);
    } catch {
      return repli;
    }
    if (brut !== brutConnu) {
      brutConnu = brut;
      valeurConnue = decoder(brut);
    }
    return valeurConnue;
  }

  function ecrire(valeur: T) {
    try {
      localStorage.setItem(cle, JSON.stringify(valeur));
    } catch {
      repli = valeur;
    }
    for (const rappel of abonnes) rappel();
  }

  function sAbonner(rappel: () => void) {
    abonnes.add(rappel);
    globalThis.addEventListener("storage", rappel);
    return () => {
      abonnes.delete(rappel);
      globalThis.removeEventListener("storage", rappel);
    };
  }

  return { sAbonner, lire, ecrire, initial };
}

/** Valeur courante du magasin ; `initial` au rendu serveur. */
export function useMagasin<T>(magasin: Magasin<T>): T {
  return useSyncExternalStore(magasin.sAbonner, magasin.lire, () => magasin.initial);
}

export function estObjet(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
