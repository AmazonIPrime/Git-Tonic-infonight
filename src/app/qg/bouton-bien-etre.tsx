"use client";

import { useState, useTransition } from "react";
import { formaterHorodatage } from "@/lib/domain/qg";
import { signalerBienEtre } from "./actions";

/** Check-in « Je vais bien » avec retour clair : envoi, reçu à HH:MM, ou pas de réseau. */
export function BoutonBienEtre() {
  const [envoiEnCours, demarrerEnvoi] = useTransition();
  const [message, setMessage] = useState("");

  function signaler() {
    demarrerEnvoi(async () => {
      try {
        await signalerBienEtre();
        setMessage(`Reçu par le QG à ${formaterHorodatage(new Date(), { jour: false })}.`);
      } catch {
        setMessage("Non envoyé, pas de réseau : réessaie.");
      }
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={signaler}
        disabled={envoiEnCours}
        className="w-full rounded border-4 px-4 py-8 text-3xl font-bold disabled:opacity-50"
      >
        Je vais bien
      </button>
      <p role="status" className="text-xl font-bold">
        {envoiEnCours ? "Envoi…" : message}
      </p>
    </div>
  );
}
