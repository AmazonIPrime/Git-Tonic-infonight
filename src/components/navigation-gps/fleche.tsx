"use client";

import { useState } from "react";
import { ecartAngulaire } from "@/lib/domain/navigation";

/**
 * Angle affiché qui suit l'angle demandé par le plus court chemin : de 350° à 10°, la flèche tourne de 20°,
 * pas de 340° en sens inverse (la transition CSS interpole l'angle tel quel).
 */
export function useAngleContinu(angle: number): number {
  const [suivi, setSuivi] = useState({ cible: angle, affiche: angle });
  // Un angle non numérique (NaN n'est égal à rien) relancerait le rendu sans fin : on garde la dernière flèche.
  if (!Number.isFinite(angle) || angle === suivi.cible) return suivi.affiche;
  const affiche = suivi.affiche + ecartAngulaire(angle, suivi.affiche);
  setSuivi({ cible: angle, affiche });
  return affiche;
}

/** Flèche de direction (encre, jamais d'accent) tournée de `angle` degrés ; transition douce, aucune si l'utilisateur la refuse. */
export function FlecheDirection({ angle, libelle, taille = 64 }: Readonly<{ angle: number; libelle: string; taille?: number }>) {
  const affiche = useAngleContinu(angle);
  return (
    <svg
      role="img"
      aria-label={libelle}
      width={taille}
      height={taille}
      viewBox="0 0 48 48"
      className="shrink-0 text-encre motion-safe:transition-transform motion-safe:duration-500 motion-safe:ease-out"
      style={{ transform: `rotate(${affiche}deg)` }}
    >
      <path d="M24 4 39 41 24 33 9 41Z" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}
