"use client";

import { useEffect, useEffectEvent, useRef, type RefObject } from "react";
import { MOTIF_VIBRATION_ALERTE, RAPPEL_ALERTE_MS } from "@/lib/domain/qg";
import { Bouton } from "@/components/ui/bouton";
import { bipSiPret, jouerBip, useAudioDebloque, vibrer, type EtatSon } from "./audio";
import { creerChoixMemorise, useChoixMemorise } from "./choix-memorise";

/** Choix mémorisé sur cet écran : « oui » si le QG a activé le son. */
export const CLE_ALERTES_SONORES = "qg-alertes-sonores";
const choixAlertes = creerChoixMemorise(CLE_ALERTES_SONORES);

/** Sonnerie à prévoir : tout de suite (nouvelle alerte non prise en charge), puis toutes les `rappelMs` (null : silence). */
export type PlanSonnerieQg = { immediate: boolean; rappelMs: number | null };

/**
 * Quand faire sonner le QG, d'après les clés des alertes NON prises en charge. Une clé nouvelle (SOS arrivé pendant
 * qu'une inactivité attend encore) sonne tout de suite ; à l'ouverture de la page (pas de rendu précédent), on attend
 * le premier rappel. Le son se tait dès que toutes les alertes sont prises en charge, sur n'importe quel écran du QG.
 */
export function planifierSonnerieQg(precedentes: readonly string[] | null, actuelles: readonly string[]): PlanSonnerieQg {
  if (actuelles.length === 0) return { immediate: false, rappelMs: null };
  const nouvelle = precedentes !== null && actuelles.some((c) => !precedentes.includes(c));
  return { immediate: nouvelle, rappelMs: RAPPEL_ALERTE_MS };
}

/** Arrête le bip en cours et la vibration. */
function taire(bip: RefObject<OscillatorNode | null>) {
  bip.current?.stop();
  bip.current = null;
  vibrer(0);
}

function messageSon(actif: boolean, son: EtatSon): string {
  if (!actif) return "Son du QG coupé : les alertes ne s'entendent pas.";
  if (son === "impossible") return "Ce navigateur ne sait pas jouer de son : surveille l'écran.";
  if (son === "bloque") return "Son activé, mais le navigateur attend un geste : touche l'écran une fois.";
  return `Son activé : un bip à chaque nouvelle alerte, puis toutes les ${RAPPEL_ALERTE_MS / 1000} s tant qu'elle n'est pas prise en charge.`;
}

/**
 * Son et vibration du QG, pilotés par le serveur : ils sonnent tant qu'une alerte n'est pas prise en charge
 * (alerteNonAcquittee), et se taisent quand l'opérateur clique « Pris en charge ». Le son demande un geste (navigateur).
 */
export function AlerteSonore({ alerteNonAcquittee, cles }: Readonly<{ alerteNonAcquittee: boolean; cles: readonly string[] }>) {
  const actif = useChoixMemorise(choixAlertes);
  const { son, contexte, debloquer, fermer } = useAudioDebloque(actif);
  const bip = useRef<OscillatorNode | null>(null);
  const precedentes = useRef<readonly string[] | null>(null);
  const actuelles = alerteNonAcquittee ? [...cles].sort((a, b) => a.localeCompare(b)) : [];
  const signature = actuelles.join("\n");

  const sonner = useEffectEvent(() => {
    vibrer([...MOTIF_VIBRATION_ALERTE]);
    if (actif) bip.current = bipSiPret(contexte);
  });

  useEffect(() => {
    const liste = signature === "" ? [] : signature.split("\n");
    const avant = precedentes.current;
    const plan = planifierSonnerieQg(avant, liste);
    precedentes.current = liste;
    if (plan.rappelMs === null) {
      // Tout vient d'être pris en charge : on coupe le bip et la vibration en cours.
      if (avant !== null && avant.length > 0) taire(bip);
      return;
    }
    if (plan.immediate) sonner();
    const rappel = setInterval(() => sonner(), plan.rappelMs);
    return () => clearInterval(rappel);
  }, [signature]);

  async function activer() {
    const etat = debloquer();
    choixAlertes.ecrire(true);
    if ((await etat) === "pret" && contexte.current) bip.current = jouerBip(contexte.current);
  }

  function couper() {
    taire(bip);
    fermer();
    choixAlertes.ecrire(false);
  }

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <p role="status" className="text-sm text-encre-2">
        {messageSon(actif, son)}
      </p>
      {actif ? (
        <Bouton variante="secondaire" onClick={couper} className="shrink-0">
          Couper le son
        </Bouton>
      ) : (
        <Bouton variante="primaire" onClick={activer} className="shrink-0">
          Activer le son du QG
        </Bouton>
      )}
    </div>
  );
}
