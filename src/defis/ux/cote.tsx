/** La cote d'une carte, dite en mots : estimation, incertitude et nombre d'observations. */
import { SEUIL_FIABLE, type Cote } from "./cotes";
import type { Genre } from "./paquet";

export const pourcent = (x: number) => `${Math.round(x * 100)} %`;

export const observations = (c: Cote) => c.propres + c.empruntees;

export function coteCourte(c: Cote): string {
  if (observations(c) === 0) return "non informative";
  return `${pourcent(c.moyenne)} (${pourcent(c.bas)} à ${pourcent(c.haut)})`;
}

export const detailObservations = (c: Cote) => `${c.propres} observation(s) propre(s), ${c.empruntees} empruntée(s)`;

export function TexteCote({ cote, genre }: Readonly<{ cote: Cote; genre: Genre }>) {
  const total = observations(cote);
  if (total === 0) {
    return (
      <p>
        <strong>Cote non informative</strong> : aucun contrôle de ce genre n&apos;a encore été fait, le risque peut être
        n&apos;importe où entre 0 et 100 %.
      </p>
    );
  }
  return (
    <div>
      <p>
        <strong>Cote : {pourcent(cote.moyenne)} de chances de trouver un problème.</strong> Le vrai taux est
        probablement entre {pourcent(cote.bas)} et {pourcent(cote.haut)} (à 90 %).
      </p>
      <p className="text-sm">
        Observations : {cote.propres} sur cette carte, {cote.empruntees} empruntées aux autres contrôles « {genre} ».
        {total < SEUIL_FIABLE && " Peu d'observations : cote encore fragile."}
      </p>
    </div>
  );
}
