import type { EquipementEnregistre } from "@/lib/data/sortie";
import type { Resultat } from "./doublons";

const CASE = "border p-2 text-left align-top";

export function TableLignes({ legende, lignes }: Readonly<{ legende: string; lignes: readonly EquipementEnregistre[] }>) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <caption className="text-left font-bold">{legende}</caption>
        <thead>
          <tr>
            {["N°", "Nom", "Catégorie", "Quantité", "État", "Batterie", "Autonomie"].map((titre) => (
              <th key={titre} scope="col" className={CASE}>
                {titre}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lignes.map((l) => (
            <tr key={l.id}>
              <td className={CASE}>{l.id}</td>
              <td className={CASE}>{l.nom}</td>
              <td className={CASE}>{l.categorie}</td>
              <td className={CASE}>{l.quantite}</td>
              <td className={CASE}>{l.operationnel ? "opérationnel" : "hors service"}</td>
              <td className={CASE}>{l.batterie === null ? "-" : `${l.batterie} %`}</td>
              <td className={CASE}>{l.autonomie === null ? "-" : `${l.autonomie} h`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function libelleVerdict({ verdict }: Resultat): string {
  if (!verdict) return "non calculé (durée et difficulté non précisées)";
  return verdict.pret ? "PRÊT À PARTIR" : "PAS PRÊT";
}

function Problemes({ verdict }: Readonly<Resultat>) {
  if (!verdict) return <span>non calculés</span>;
  if (verdict.problemes.length === 0) return <span>aucun</span>;
  return (
    <ul className="list-disc pl-4">
      {verdict.problemes.map((p, rang) => (
        <li key={`${rang}-${p}`}>{p}</li>
      ))}
    </ul>
  );
}

export function Comparaison({ avant, apres }: Readonly<{ avant: Resultat; apres: Resultat }>) {
  const mesures = [
    { titre: "Verdict", lire: libelleVerdict },
    { titre: "Eau comptée", lire: (r: Resultat) => `${r.eauLitres} L` },
    { titre: "Vivres comptés", lire: (r: Resultat) => `${r.vivresKcal} kcal` },
    { titre: "Problèmes", lire: (r: Resultat) => <Problemes {...r} /> },
  ];
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr>
            <th scope="col" className={CASE}>Résultat</th>
            <th scope="col" className={CASE}>Avant (saisie actuelle)</th>
            <th scope="col" className={CASE}>Après correction</th>
          </tr>
        </thead>
        <tbody>
          {mesures.map(({ titre, lire }) => (
            <tr key={titre}>
              <th scope="row" className={CASE}>{titre}</th>
              <td className={CASE}>{lire(avant)}</td>
              <td className={CASE}>{lire(apres)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
