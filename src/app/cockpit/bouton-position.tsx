"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Bouton, type VarianteBouton } from "@/components/ui/bouton";

/** Bouton qui recharge `destination` (par défaut le cockpit) avec la position du téléphone en `?lat=..&lon=..`. */
export function BoutonPosition({
  destination = "/cockpit",
  libelle = "Me localiser",
  variante = "primaire",
}: Readonly<{ destination?: string; libelle?: string; variante?: VarianteBouton }>) {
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
      <Bouton variante={variante} taille="lg" pleineLargeur icone="localiser" onClick={localiser}>
        {libelle}
      </Bouton>
      <p role="status" className="mt-1 text-sm text-encre-2">
        {etat}
      </p>
    </div>
  );
}
