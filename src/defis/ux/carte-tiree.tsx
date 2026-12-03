/** La carte en main : un seul geste à vérifier, deux gros boutons pour répondre. */
import { repondre, reposer } from "./actions";
import { TexteCote } from "./cote";
import type { Cote } from "./cotes";
import { BOUTON, ChampsSortie } from "./elements";
import type { Carte, Sortie } from "./paquet";

export function CarteTiree({
  numero,
  carte,
  cote,
  sortie,
}: Readonly<{ numero: number; carte: Carte; cote: Cote; sortie: Sortie | null }>) {
  return (
    <article aria-label="Carte tirée" className="flex flex-col gap-3 rounded-2xl border-4 p-4">
      <h3 className="text-xl font-bold">
        <span aria-hidden="true">♠ </span>
        {carte.titre}
      </h3>
      <p className="text-lg">{carte.consigne}</p>
      {carte.signalements.length > 0 && (
        <div>
          <p className="font-bold">Carte prioritaire, le calcul de la sortie signale :</p>
          <ul className="list-disc pl-6">
            {carte.signalements.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </div>
      )}
      <TexteCote cote={cote} genre={carte.genre} />
      <form action={repondre} className="grid grid-cols-2 gap-3">
        <ChampsSortie sortie={sortie} />
        <input type="hidden" name="numero" value={numero} />
        <button className={`${BOUTON} border-green-700`} name="resultat" value="conforme">
          ✔ Conforme
        </button>
        <button className={`${BOUTON} border-red-700`} name="resultat" value="probleme">
          ✖ Problème trouvé
        </button>
      </form>
      <form action={reposer}>
        <button className="py-2 underline">Reposer la carte sans répondre</button>
      </form>
    </article>
  );
}
