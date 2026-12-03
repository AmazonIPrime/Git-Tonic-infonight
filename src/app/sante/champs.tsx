import type { Position } from "@/lib/domain/cockpit";

/** Style commun des champs de saisie de la page santé. */
export const CHAMP = "block w-full rounded border p-3 bg-background";

/** Position cachée dans un formulaire, pour la garder au retour sur /sante. */
export function ChampsPosition({ position }: Readonly<{ position: Position | null }>) {
  if (!position) return null;
  return (
    <>
      <input type="hidden" name="lat" value={position.lat} />
      <input type="hidden" name="lon" value={position.lon} />
    </>
  );
}
