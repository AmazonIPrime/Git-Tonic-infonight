"use client";

import { formaterCap, normaliserCap } from "@/lib/domain/navigation";
import { useAngleContinu } from "./fleche";

/**
 * Boussole du mode immersif : une rose sobre (aiguille encre vers le nord, pointe claire vers le sud) qui tourne à
 * l'inverse du cap de la carte, donc montre toujours où est le nord à l'écran. Un toucher met la carte nord en haut ;
 * un second toucher la remet dans le sens de la marche.
 */
export function Boussole({
  capCarte,
  nordEnHaut,
  surBasculer,
}: Readonly<{
  /** Orientation réelle de la carte, en degrés (0 = nord en haut). Sans cap connu, la carte garde la dernière. */
  capCarte: number | null;
  nordEnHaut: boolean;
  surBasculer: () => void;
}>) {
  const cap = capCarte === null ? null : normaliserCap(capCarte);
  const angle = useAngleContinu(nordEnHaut || cap === null ? 0 : -cap);
  let etat = "Cap inconnu";
  if (nordEnHaut) etat = "Nord en haut";
  else if (cap !== null) etat = formaterCap(cap);
  const action = nordEnHaut ? "Reprendre le sens de la marche" : "Mettre le nord en haut";
  return (
    <button
      type="button"
      aria-label={`Boussole : ${etat}. ${action}`}
      aria-pressed={nordEnHaut}
      onClick={surBasculer}
      className="pointer-events-auto flex size-12 items-center justify-center rounded-full border border-ligne bg-surface text-encre shadow-md transition-colors hover:bg-creux aria-pressed:border-encre"
    >
      <svg aria-hidden="true" width="36" height="36" viewBox="0 0 48 48" className="motion-safe:transition-transform motion-safe:duration-500 motion-safe:ease-out" style={{ transform: `rotate(${angle}deg)` }}>
        <circle cx="24" cy="24" r="21" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-ligne" />
        <path d="M24 7 29.5 24H18.5Z" fill="currentColor" />
        <path d="M24 41 18.5 24H29.5Z" fill="currentColor" className="text-encre-3" />
      </svg>
    </button>
  );
}
