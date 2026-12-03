"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { MOTIF_VIBRATION_ALERTE, RAPPEL_ALERTE_MS, planifierSonnerie, type Statut } from "@/lib/domain/qg";
import { bipSiPret, jouerBip, useAudioDebloque, vibrer, type EtatSon } from "./audio";
import { creerChoixMemorise, useChoixMemorise } from "./choix-memorise";

/** Choix mémorisé sur ce téléphone : « oui » si le QG a activé les alertes sonores. */
export const CLE_ALERTES_SONORES = "qg-alertes-sonores";
const choixAlertes = creerChoixMemorise(CLE_ALERTES_SONORES);

function messageSon(actif: boolean, son: EtatSon): string {
  if (!actif) return "Alertes sonores désactivées.";
  if (son === "impossible") return "Ce navigateur ne sait pas jouer de son : seule la vibration préviendra.";
  if (son === "bloque") {
    return "Alertes sonores activées, mais le navigateur attend un geste : touche l'écran une fois, sinon le téléphone ne pourra ni sonner ni vibrer.";
  }
  return `Alertes sonores activées : un bip retentit quand le QG passe en ALERTE, puis toutes les ${RAPPEL_ALERTE_MS / 1000} s jusqu'à « Alerte vue ».`;
}

/** Prévient le QG d'un bip et d'une vibration quand l'explorateur passe en ALERTE, et le rappelle jusqu'à « Alerte vue ». */
export function AlerteSonore({ statut }: Readonly<{ statut: Statut }>) {
  const actif = useChoixMemorise(choixAlertes);
  const { son, contexte, debloquer, fermer } = useAudioDebloque(actif);
  const bip = useRef<OscillatorNode | null>(null);
  const statutPrecedent = useRef<Statut | null>(null);
  const [vue, setVue] = useState(false);
  const [statutAffiche, setStatutAffiche] = useState(statut);

  // « Alerte vue » ne vaut que pour l'alerte en cours : tout changement de statut l'efface.
  if (statut !== statutAffiche) {
    setStatutAffiche(statut);
    setVue(false);
  }

  const sonner = useEffectEvent(() => {
    vibrer([...MOTIF_VIBRATION_ALERTE]);
    if (actif) bip.current = bipSiPret(contexte);
  });

  useEffect(() => {
    const precedent = statutPrecedent.current;
    statutPrecedent.current = statut;
    const plan = planifierSonnerie(precedent, statut, vue);
    if (plan.immediate) sonner();
    if (plan.rappelMs === null) return;
    const rappel = setInterval(() => sonner(), plan.rappelMs);
    return () => clearInterval(rappel);
  }, [statut, vue]);

  async function activer() {
    const etat = debloquer();
    choixAlertes.ecrire(true);
    if ((await etat) === "pret" && contexte.current) bip.current = jouerBip(contexte.current);
  }

  function arreterSonnerie() {
    bip.current?.stop();
    bip.current = null;
    vibrer(0);
  }

  function marquerVue() {
    setVue(true);
    arreterSonnerie();
  }

  function couper() {
    arreterSonnerie();
    fermer();
    choixAlertes.ecrire(false);
  }

  return (
    <div className="flex flex-col gap-2">
      {statut === "alerte" && !vue && (
        <button type="button" onClick={marquerVue} className="w-full rounded border-4 border-red-600 px-4 py-8 text-3xl font-bold">
          Alerte vue
        </button>
      )}
      <p role="status">{messageSon(actif, son)}</p>
      {actif ? (
        <button type="button" onClick={couper} className="w-full rounded border-4 px-4 py-4 text-xl font-bold">
          Couper le son
        </button>
      ) : (
        <button type="button" onClick={activer} className="w-full rounded border-4 px-4 py-4 text-xl font-bold">
          Activer les alertes sonores
        </button>
      )}
    </div>
  );
}
