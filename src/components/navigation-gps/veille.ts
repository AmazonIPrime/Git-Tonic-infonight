"use client";

import { useEffect, useState } from "react";

/**
 * Garde l'écran allumé tant que `actif` (Screen Wake Lock) : l'explorateur suit la flèche sans toucher le
 * téléphone. Le navigateur relâche le verrou quand l'appli passe en arrière-plan : on le reprend au retour.
 * Sans l'API (ancien navigateur), rien ne se passe : `active` reste faux.
 */
export function useVeille(actif: boolean): { active: boolean } {
  const [active, setActive] = useState(false);

  useEffect(() => {
    const verrouillage = typeof navigator === "undefined" ? undefined : navigator.wakeLock;
    if (!actif || !verrouillage) return;
    let fini = false;
    let verrou: WakeLockSentinel | null = null;
    // Une seule demande à la fois : deux demandes croisées donneraient deux verrous, dont un jamais relâché (écran
    // allumé après la navigation). Un retour au premier plan pendant la demande est rejoué à la fin de celle-ci.
    let enCours = false;
    let aRejouer = false;

    const acquerir = async () => {
      if (enCours) {
        aRejouer = true;
        return;
      }
      if (document.visibilityState !== "visible" || (verrou && !verrou.released)) return;
      enCours = true;
      try {
        const nouveau = await verrouillage.request("screen");
        if (fini) {
          await nouveau.release();
          return;
        }
        verrou = nouveau;
        nouveau.addEventListener("release", () => setActive(false));
        setActive(true);
      } catch {
        // Refus (économie d'énergie, page cachée) : l'écran s'éteindra comme d'habitude.
        setActive(false);
      } finally {
        enCours = false;
        if (aRejouer && !fini) {
          aRejouer = false;
          void acquerir();
        }
      }
    };
    const surVisibilite = () => void acquerir();

    void acquerir();
    document.addEventListener("visibilitychange", surVisibilite);
    return () => {
      fini = true;
      document.removeEventListener("visibilitychange", surVisibilite);
      if (verrou && !verrou.released) void verrou.release();
    };
  }, [actif]);

  return { active: actif && active };
}
