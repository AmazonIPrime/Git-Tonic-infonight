import { Bouton } from "@/components/ui/bouton";
import { Champ } from "@/components/ui/champ";

/** Saisie à la main de la position, repliée : sert quand la géolocalisation du téléphone est refusée. */
export function PositionManuelle() {
  return (
    <details className="rounded-2xl border border-ligne bg-surface p-4">
      <summary className="flex min-h-11 cursor-pointer items-center font-semibold">Saisir la position à la main</summary>
      <form className="mt-2 flex flex-col gap-3">
        <Champ libelle="Latitude" name="lat" type="number" step="any" min="-90" max="90" required />
        <Champ libelle="Longitude" name="lon" type="number" step="any" min="-180" max="180" required />
        <Bouton type="submit" variante="primaire">
          Voir la météo
        </Bouton>
      </form>
    </details>
  );
}
