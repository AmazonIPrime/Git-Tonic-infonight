"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { INTERVALLE_RAFRAICHISSEMENT_QG_MS } from "@/lib/domain/qg";

/** Relit régulièrement l'état du QG : l'alerte d'inactivité doit apparaître même si personne ne touche l'écran. */
export function Rafraichisseur() {
  const routeur = useRouter();
  useEffect(() => {
    const intervalle = setInterval(() => routeur.refresh(), INTERVALLE_RAFRAICHISSEMENT_QG_MS);
    return () => clearInterval(intervalle);
  }, [routeur]);
  return null;
}
