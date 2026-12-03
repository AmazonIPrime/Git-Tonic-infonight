import type { Sortie } from "./paquet";

export const BOUTON = "rounded-xl border-4 px-4 py-4 text-lg font-bold";

/** La sortie choisie voyage avec chaque formulaire : le serveur reconstruit le même paquet. */
export function ChampsSortie({ sortie }: Readonly<{ sortie: Sortie | null }>) {
  return (
    <>
      <input type="hidden" name="heures" value={sortie?.heures ?? ""} />
      <input type="hidden" name="difficulte" value={sortie?.difficulte ?? ""} />
    </>
  );
}
