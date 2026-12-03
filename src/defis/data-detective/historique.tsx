import type { Decision } from "./decisions";
import type { Choix } from "./doublons";
import { Comparaison, TableLignes } from "./tableaux";

const LIBELLES: Record<Choix, string> = { corrigee: "Correction acceptée", a_verifier: "Anomalie laissée à vérifier" };

function Entree({ decision }: Readonly<{ decision: Decision }>) {
  const { choix, date, motif, details } = decision;
  const { sortie, lignes, avant, apres, conservee = lignes[0].id } = details;
  return (
    <li className="flex flex-col gap-2 border-t pt-3">
      <p>
        <strong>{LIBELLES[choix]}</strong> le {date} (UTC) : {lignes[0].nom} ({lignes[0].categorie}).
      </p>
      <p>Motif : {motif}</p>
      <details>
        <summary className="cursor-pointer">Voir les lignes et le résultat au moment de la décision</summary>
        <div className="mt-2 flex flex-col gap-2">
          <p>{sortie ? `Sortie examinée : ${sortie.heures} h (${sortie.difficulte}).` : "Aucune sortie précisée."}</p>
          <TableLignes
            legende={choix === "corrigee" ? `Lignes avant correction (seule la n° ${conservee} a été gardée)` : "Lignes concernées"}
            lignes={lignes}
          />
          <Comparaison avant={avant} apres={apres} />
        </div>
      </details>
    </li>
  );
}

export function Historique({ decisions }: Readonly<{ decisions: readonly Decision[] }>) {
  return (
    <details className="rounded border p-3">
      <summary className="cursor-pointer font-bold">Décisions enregistrées ({decisions.length})</summary>
      {decisions.length === 0 ? (
        <p className="mt-2">Aucune décision pour le moment.</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-3">
          {decisions.map((d) => (
            <Entree key={d.id} decision={d} />
          ))}
        </ul>
      )}
    </details>
  );
}
