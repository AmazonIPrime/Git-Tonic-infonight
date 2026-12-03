"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** Bouton qui recharge `destination` (par défaut le cockpit) avec la position du téléphone en `?lat=..&lon=..`. */
export function BoutonPosition({ destination = "/cockpit" }: Readonly<{ destination?: string }>) {
  const routeur = useRouter();
  const [etat, setEtat] = useState("");

  function localiser() {
    if (!navigator.geolocation) {
      setEtat("Position indisponible sur cet appareil : saisis-la ci-dessous.");
      return;
    }
    setEtat("Recherche de la position…");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setEtat("");
        routeur.replace(`${destination}?lat=${coords.latitude.toFixed(4)}&lon=${coords.longitude.toFixed(4)}`);
      },
      () => setEtat("Position refusée ou introuvable : saisis-la ci-dessous."),
      { timeout: 10000 },
    );
  }

  return (
    <div>
      <button type="button" onClick={localiser} className="w-full rounded border-2 px-4 py-4 text-xl font-bold">
        Me localiser
      </button>
      <p role="status">{etat}</p>
    </div>
  );
}
