import { useEffect, useState, useSyncExternalStore } from "react";

/**
 * attente : demande en cours ou à refaire au retour sur l'appli ; actif : l'écran reste allumé ;
 * refuse : le téléphone a dit non (économie d'énergie...) ; indisponible : navigateur sans Wake Lock.
 */
export type EtatVerrou = "attente" | "actif" | "refuse" | "indisponible";

function sansAbonnement() {
  return () => {};
}

/**
 * Garde l'écran allumé tant que `actif` (Screen Wake Lock API, sans dépendance). Le navigateur libère le verrou
 * quand la page passe en arrière-plan : on le redemande au retour (visibilitychange). Un refus n'est pas une erreur,
 * la surveillance continue et se recalcule au retour.
 */
export function useVerrouEcran(actif: boolean): EtatVerrou {
  const disponible = useSyncExternalStore(
    sansAbonnement,
    () => "wakeLock" in navigator,
    () => true,
  );
  const [etat, setEtat] = useState<EtatVerrou>("attente");

  useEffect(() => {
    if (!actif || !disponible) return;
    let sentinelle: WakeLockSentinel | null = null;
    let demandeEnCours = false;
    let fini = false;

    function surLiberation() {
      sentinelle = null;
      if (!fini) setEtat("attente");
    }

    async function demander() {
      if (fini || sentinelle || demandeEnCours || document.visibilityState !== "visible") return;
      demandeEnCours = true;
      try {
        const obtenue = await navigator.wakeLock.request("screen");
        if (fini) {
          await obtenue.release();
          return;
        }
        sentinelle = obtenue;
        obtenue.addEventListener("release", surLiberation);
        setEtat("actif");
      } catch {
        if (!fini) setEtat("refuse");
      } finally {
        demandeEnCours = false;
      }
    }

    void demander();
    document.addEventListener("visibilitychange", demander);
    return () => {
      fini = true;
      document.removeEventListener("visibilitychange", demander);
      sentinelle?.removeEventListener("release", surLiberation);
      sentinelle?.release().catch(() => undefined);
      setEtat("attente");
    };
  }, [actif, disponible]);

  return disponible ? etat : "indisponible";
}
