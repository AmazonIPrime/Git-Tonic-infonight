import { useEffect, useEffectEvent, useRef } from "react";
import { DELAI_PREMIERE_MESURE_MS, SEUIL_MOUVEMENT, intensiteMouvement } from "@/lib/domain/qg";
import type { RaisonBattement } from "@/lib/domain/qg-contrat";
import { VERIFICATION_TELEPHONE_MS, raisonBattement, type ResumeTelephone } from "@/lib/domain/qg-telephone";
import { lireBatterie, lirePosition, magasinCapteurs, majCapteurs, permissionMouvementRequise } from "./capteurs";
import { envoyerBattement, magasinFile, viderFile } from "./file-envoi";
import { nouvelId } from "./identifiant";

/**
 * Battement du téléphone tant que la télé-assistance est active : toutes les 30 s, il relève la position (GPS, au plus
 * une minute d'âge), la batterie et le mouvement maximal depuis le dernier battement, et n'envoie que s'il y a une
 * raison (démarrage, 3 min écoulées, déplacement, batterie, reprise du mouvement, retour du réseau). Tout passe par la
 * file hors ligne, avec l'heure d'origine.
 */
export function useBattement(active: boolean) {
  const precedent = useRef<ResumeTelephone | null>(null);
  const dernierEnvoiMs = useRef<number | null>(null);
  const intensiteMax = useRef<number | null>(null);
  const enCours = useRef(false);

  const verifier = useEffectEvent(async (forcee: RaisonBattement | null) => {
    if (enCours.current) return;
    enCours.current = true;
    try {
      const [lue, batterie] = await Promise.all([lirePosition(), lireBatterie()]);
      const max = intensiteMax.current;
      const actuel: ResumeTelephone = {
        position: lue ?? magasinCapteurs.lire().position,
        batterie,
        mouvement: max !== null && max >= SEUIL_MOUVEMENT,
      };
      const maintenant = Date.now();
      const raison = forcee ?? raisonBattement(precedent.current, actuel, dernierEnvoiMs.current, maintenant);
      if (raison === null) return;
      envoyerBattement({
        id: nouvelId(),
        mesureLe: new Date(maintenant).toISOString(),
        raison,
        position: actuel.position,
        batterie,
        activite: max === null ? null : { mouvement: actuel.mouvement, intensiteMax: Math.round(max * 100) / 100 },
      });
      precedent.current = actuel;
      dernierEnvoiMs.current = maintenant;
      intensiteMax.current = null;
    } finally {
      enCours.current = false;
    }
  });

  useEffect(() => {
    if (!active) return;
    precedent.current = null;
    dernierEnvoiMs.current = null;
    void verifier(null);
    const sansMesure = setTimeout(() => {
      if (magasinCapteurs.lire().mouvement === "inconnu") {
        majCapteurs({ mouvement: permissionMouvementRequise() ? "a_autoriser" : "indisponible" });
      }
    }, DELAI_PREMIERE_MESURE_MS);
    function surMouvement(e: DeviceMotionEvent) {
      const intensite = intensiteMouvement(e.acceleration, e.accelerationIncludingGravity);
      if (intensite === null) return;
      majCapteurs({ mouvement: "actif" });
      intensiteMax.current = Math.max(intensiteMax.current ?? 0, intensite);
    }
    function surVisibilite() {
      if (document.visibilityState === "visible") void verifier(null);
    }
    function surReseau() {
      void verifier("reprise_reseau");
    }
    const intervalle = setInterval(() => void verifier(null), VERIFICATION_TELEPHONE_MS);
    globalThis.addEventListener("devicemotion", surMouvement);
    globalThis.addEventListener("online", surReseau);
    document.addEventListener("visibilitychange", surVisibilite);
    return () => {
      clearTimeout(sansMesure);
      clearInterval(intervalle);
      globalThis.removeEventListener("devicemotion", surMouvement);
      globalThis.removeEventListener("online", surReseau);
      document.removeEventListener("visibilitychange", surVisibilite);
    };
  }, [active]);
}

/**
 * La file se vide au montage, au retour du réseau et toutes les 30 s tant qu'elle n'est pas vide, que la
 * télé-assistance soit active ou non (un SOS doit partir même si elle a été coupée). `enPlus` : tâche du même tour
 * (contacts à renvoyer).
 */
export function useVidageFile(enPlus: () => void) {
  const tour = useEffectEvent(() => {
    if (magasinFile.lire().length > 0) void viderFile();
    enPlus();
  });

  useEffect(() => {
    void viderFile();
    const intervalle = setInterval(tour, VERIFICATION_TELEPHONE_MS);
    globalThis.addEventListener("online", tour);
    return () => {
      clearInterval(intervalle);
      globalThis.removeEventListener("online", tour);
    };
  }, []);
}
