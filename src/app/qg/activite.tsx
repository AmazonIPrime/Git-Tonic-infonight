"use client";

import { startTransition, useEffect, useRef, useState } from "react";
import { SEUIL_MOUVEMENT, intensiteMouvement, mouvementAEnregistrer } from "@/lib/domain/qg";
import { signalerMouvement } from "./actions";

type EtatCapteur = "eteint" | "indisponible" | "refuse" | "actif";

/** Safari (iOS) demande l'accord de l'utilisateur avant de donner le capteur de mouvement. */
type DeviceMotionAvecPermission = { requestPermission?: () => Promise<string> };

const MESSAGES: Record<Exclude<EtatCapteur, "actif">, string> = {
  eteint: "",
  indisponible: "Ce téléphone ou ce navigateur ne fournit pas de capteur de mouvement : utilise « Je vais bien ».",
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

function heureLocale(): string {
  return new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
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
  const dernierEnvoiMs = useRef<number | null>(null);

  useEffect(() => {
    if (capteur !== "actif") return;
    function surMouvement(evenement: DeviceMotionEvent) {
      const intensite = intensiteMouvement(evenement.acceleration);
      if (intensite === null) return;
      setRecu(true);
      setMouvement(intensite >= SEUIL_MOUVEMENT);
      const maintenant = Date.now();
      if (!mouvementAEnregistrer(intensite, dernierEnvoiMs.current, maintenant)) return;
      dernierEnvoiMs.current = maintenant;
      startTransition(async () => {
        try {
          await signalerMouvement(intensite);
          setEnvoi(`Dernier mouvement transmis au QG à ${heureLocale()}.`);
        } catch {
          setEnvoi("Mouvement non transmis au QG (réseau ?) : nouvel essai au prochain mouvement.");
          dernierEnvoiMs.current = null;
        }
      });
    }
    window.addEventListener("devicemotion", surMouvement);
    return () => window.removeEventListener("devicemotion", surMouvement);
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
