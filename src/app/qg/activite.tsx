"use client";

import { startTransition, useEffect, useRef, useState } from "react";
import {
  DELAI_PREMIERE_MESURE_MS,
  DELAI_REESSAI_MOUVEMENT_MS,
  SEUIL_MOUVEMENT,
  envoiMouvementPossible,
  formaterHorodatage,
  intensiteMouvement,
  prochainEnvoiMouvement,
} from "@/lib/domain/qg";
import { signalerMouvement } from "./actions";

type EtatCapteur = "eteint" | "indisponible" | "refuse" | "actif";

/** Safari (iOS) demande l'accord de l'utilisateur avant de donner le capteur de mouvement. */
type DeviceMotionAvecPermission = { requestPermission?: () => Promise<string> };

const MESSAGES: Record<Exclude<EtatCapteur, "actif">, string> = {
  eteint: "",
  indisponible: "Ce téléphone ou ce navigateur ne fournit pas de mesure de mouvement : utilise « Je vais bien ».",
  refuse: "Accès au capteur de mouvement refusé : utilise « Je vais bien ».",
};

async function autoriserCapteur(): Promise<EtatCapteur> {
  if (typeof DeviceMotionEvent === "undefined") return "indisponible";
  const capteur = DeviceMotionEvent as unknown as DeviceMotionAvecPermission;
  if (!capteur.requestPermission) return "actif";
  try {
    return (await capteur.requestPermission()) === "granted" ? "actif" : "refuse";
  } catch {
    return "refuse";
  }
}

async function transmettre(intensite: number): Promise<boolean> {
  try {
    return await signalerMouvement(intensite);
  } catch {
    return false;
  }
}

function libelleActivite(recu: boolean, mouvement: boolean): string {
  if (!recu) return "Capteur activé, en attente de ses premières mesures…";
  return mouvement ? "Mouvement détecté" : "Aucun mouvement en ce moment";
}

/** Activité réelle du téléphone (DeviceMotion) : au plus un relevé en base par intervalle. */
export function Activite() {
  const [capteur, setCapteur] = useState<EtatCapteur>("eteint");
  const [recu, setRecu] = useState(false);
  const [mouvement, setMouvement] = useState(false);
  const [envoi, setEnvoi] = useState("");
  const prochainEnvoiMs = useRef(0);

  useEffect(() => {
    if (capteur !== "actif") return;
    const sansMesure = setTimeout(() => setCapteur("indisponible"), DELAI_PREMIERE_MESURE_MS);
    function surMouvement(evenement: DeviceMotionEvent) {
      const intensite = intensiteMouvement(evenement.acceleration, evenement.accelerationIncludingGravity);
      if (intensite === null) return;
      clearTimeout(sansMesure);
      setRecu(true);
      setMouvement(intensite >= SEUIL_MOUVEMENT);
      const maintenant = Date.now();
      if (!envoiMouvementPossible(intensite, prochainEnvoiMs.current, maintenant)) return;
      prochainEnvoiMs.current = prochainEnvoiMouvement(maintenant, true);
      startTransition(async () => {
        if (await transmettre(intensite)) {
          setEnvoi(`Dernier mouvement transmis au QG à ${formaterHorodatage(new Date(), { jour: false })}.`);
          return;
        }
        prochainEnvoiMs.current = prochainEnvoiMouvement(Date.now(), false);
        setEnvoi(`Mouvement non transmis au QG (réseau ?) : nouvel essai dans ${DELAI_REESSAI_MOUVEMENT_MS / 1000} s.`);
      });
    }
    window.addEventListener("devicemotion", surMouvement);
    return () => {
      clearTimeout(sansMesure);
      window.removeEventListener("devicemotion", surMouvement);
    };
  }, [capteur]);

  async function activer() {
    setCapteur(await autoriserCapteur());
  }

  return (
    <section aria-label="Activité" className="flex flex-col gap-3">
      <h2 className="text-xl font-bold">Activité</h2>
      {capteur === "eteint" && (
        <button type="button" onClick={activer} className="w-full rounded border-4 px-4 py-6 text-2xl font-bold">
          Activer la détection de mouvement
        </button>
      )}
      <p role="status" className="text-xl font-bold">
        {capteur === "actif" ? libelleActivite(recu, mouvement) : MESSAGES[capteur]}
      </p>
      {envoi && <p>{envoi}</p>}
    </section>
  );
}
