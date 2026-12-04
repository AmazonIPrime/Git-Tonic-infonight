import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { INTERVALLE_ETAT_QG_MS, type EtatConsolide } from "@/lib/domain/qg-contrat";

/** Adresse relative de l'état consolidé (même origine, aucun hôte en dur). */
export const ROUTE_ETAT = "/api/qg/etat";

/** Vrai si `candidat` est au moins aussi récent que `actuel` (dates ISO du serveur). */
export function plusRecent(candidat: EtatConsolide, actuel: EtatConsolide): boolean {
  return Date.parse(candidat.genereLe) >= Date.parse(actuel.genereLe);
}

export type EtatSuivi = {
  etat: EtatConsolide;
  /** Le dernier appel a échoué (réseau, serveur) : on garde la dernière donnée reçue et on le dit. */
  horsLigne: boolean;
  /** Heure (ms, horloge de cet écran) de la dernière donnée reçue. */
  recuLeMs: number;
  relire: () => Promise<void>;
};

/**
 * État du QG tenu à jour par UN seul mécanisme : GET /api/qg/etat toutes les INTERVALLE_ETAT_QG_MS, au retour sur
 * l'onglet, au retour du réseau, et à la demande (juste après une prise en charge). On ne s'arrête pas onglet caché :
 * le QG doit sonner tant que son onglet est ouvert. Une réponse partie avant une autre déjà appliquée est ignorée.
 */
export function useEtatQg(etatInitial: EtatConsolide): EtatSuivi {
  const [etat, setEtat] = useState(etatInitial);
  const [horsLigne, setHorsLigne] = useState(false);
  const [recuLeMs, setRecuLeMs] = useState(() => Date.now());
  const [initialVu, setInitialVu] = useState(etatInitial.genereLe);
  const demandes = useRef(0);
  const appliquee = useRef(0);

  // Après une Server Action, refresh() renvoie un état serveur neuf : on ne l'adopte que s'il est plus récent.
  if (initialVu !== etatInitial.genereLe) {
    setInitialVu(etatInitial.genereLe);
    if (plusRecent(etatInitial, etat)) setEtat(etatInitial);
  }

  const relire = useCallback(async () => {
    const numero = ++demandes.current;
    try {
      const reponse = await fetch(ROUTE_ETAT, { cache: "no-store", headers: { accept: "application/json" } });
      if (!reponse.ok) throw new Error(`HTTP ${reponse.status}`);
      const recu = (await reponse.json()) as EtatConsolide;
      if (numero < appliquee.current) return;
      appliquee.current = numero;
      setEtat((actuel) => (plusRecent(recu, actuel) ? recu : actuel));
      setHorsLigne(false);
      setRecuLeMs(Date.now());
    } catch {
      if (numero < appliquee.current) return;
      appliquee.current = numero;
      setHorsLigne(true);
    }
  }, []);

  useEffect(() => {
    const intervalle = setInterval(() => void relire(), INTERVALLE_ETAT_QG_MS);
    function surVisibilite() {
      if (document.visibilityState === "visible") void relire();
    }
    function surReseau() {
      void relire();
    }
    document.addEventListener("visibilitychange", surVisibilite);
    globalThis.addEventListener("online", surReseau);
    return () => {
      clearInterval(intervalle);
      document.removeEventListener("visibilitychange", surVisibilite);
      globalThis.removeEventListener("online", surReseau);
    };
  }, [relire]);

  return { etat, horsLigne, recuLeMs, relire };
}

function abonnerSeconde(rappel: () => void) {
  const id = setInterval(rappel, 1000);
  return () => clearInterval(id);
}

/** Heure de cet écran à la seconde, pour « il y a 12 s » ; null au rendu serveur (pas d'écart d'hydratation). */
export function useSecondeCourante(): number | null {
  return useSyncExternalStore(
    abonnerSeconde,
    () => Math.floor(Date.now() / 1000),
    () => null,
  );
}
