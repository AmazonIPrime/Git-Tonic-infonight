import { BadgeNiveau } from "./badge-niveau";
import type { Niveau } from "./niveaux";

/** Lecture d'instrument (cockpit, santé). Sans valeur réelle, on écrit « Indisponible » : jamais de valeur inventée. */
export function Mesure({ libelle, valeur, unite, niveau }: Readonly<{ libelle: string; valeur: string | null; unite?: string; niveau?: Niveau }>) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-sm font-medium text-encre-2">{libelle}</span>
      {valeur === null ? (
        <span className="text-xl font-medium text-encre-3">Indisponible</span>
      ) : (
        <span className="flex items-baseline gap-1.5">
          <span className="text-4xl font-semibold">{valeur}</span>
          {unite && <span className="text-lg text-encre-3">{unite}</span>}
        </span>
      )}
      {niveau && (
        <span>
          <BadgeNiveau niveau={niveau} />
        </span>
      )}
    </div>
  );
}
