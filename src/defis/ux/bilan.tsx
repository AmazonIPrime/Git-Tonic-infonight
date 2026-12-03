/** Ce que la dernière réponse a appris au tirage, et le tableau des cotes. */
import { coteCourte, detailObservations, observations } from "./cote";
import { coter, type Observation } from "./cotes";
import type { Carte } from "./paquet";

export function DerniereReponse({ paquet, historique }: Readonly<{ paquet: Carte[]; historique: Observation[] }>) {
  const derniere = historique.at(-1);
  if (!derniere) return null;
  const carte = paquet.find((c) => c.cle === derniere.cle);
  return (
    <div role="status" className="rounded-lg border p-3">
      <p>
        Dernière réponse : « {derniere.titre} », <strong>{derniere.probleme ? "problème trouvé" : "conforme"}</strong>.
        +1 jeton.
      </p>
      {carte && (
        <p>
          Ce que le tirage a appris : cote avant {coteCourte(coter(carte, historique.slice(0, -1)))}, après{" "}
          {coteCourte(coter(carte, historique))}.
        </p>
      )}
      {derniere.probleme && (
        <p>Corrige sur place, puis mets « Mon équipement » à jour pour que le verdict en tienne compte.</p>
      )}
    </div>
  );
}

export function TableauDesCotes({ paquet, historique }: Readonly<{ paquet: Carte[]; historique: Observation[] }>) {
  const lignes = paquet
    .map((carte) => ({ carte, cote: coter(carte, historique) }))
    // Les cotes sans aucune observation passent en dernier : leur moyenne ne veut rien dire.
    .sort((a, b) => Number(observations(b.cote) > 0) - Number(observations(a.cote) > 0) || b.cote.moyenne - a.cote.moyenne);
  return (
    <details className="rounded-lg border p-3">
      <summary className="py-2 font-bold">Tableau des cotes et fonctionnement de l&apos;IA</summary>
      <p className="my-2 text-sm">
        Un bandit à échantillonnage de Thompson apprend de tes seules réponses ({historique.length} à ce jour). Pour
        chaque carte, il tire au sort un taux de problème plausible selon sa loi Bêta et sort la carte au taux le plus
        haut : les contrôles qui révèlent des problèmes reviennent plus souvent, les méconnus gardent leur chance. Les
        alertes du calcul de la sortie passent avant. Ce n&apos;est pas un modèle de langage.
      </p>
      <ul className="list-disc pl-6">
        {lignes.map(({ carte, cote }) => (
          <li key={carte.cle}>
            {carte.titre} : {coteCourte(cote)}, {detailObservations(cote)}
          </li>
        ))}
      </ul>
    </details>
  );
}
