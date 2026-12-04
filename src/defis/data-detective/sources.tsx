import type { EquipementEnregistre } from "@/lib/data/sortie";
import { BESOINS_PAR_HEURE, calculerBesoins, DIFFICULTES, MARGE_SECURITE } from "@/lib/domain/sortie";
import { totaux, type Sortie } from "./doublons";
import { TableLignes } from "./tableaux";

function Calcul({ sortie }: Readonly<{ sortie: Sortie | null }>) {
  if (!sortie) return <p>Indique la durée et la difficulté pour voir le calcul des besoins de ta sortie.</p>;
  const parHeure = BESOINS_PAR_HEURE[sortie.difficulte];
  const besoins = calculerBesoins(sortie.heures, sortie.difficulte);
  const facteur = `× ${sortie.heures} h × ${MARGE_SECURITE}`;
  return (
    <p>
      Ta sortie ({sortie.difficulte}) : eau {parHeure.eauLitres} L/h {facteur} = {besoins.eauLitres} L ; vivres{" "}
      {parHeure.vivresKcal} kcal/h {facteur} = {besoins.vivresKcal} kcal ; batteries : {besoins.autonomieHeures} h.
    </p>
  );
}

export function Sources({ equipements, sortie }: Readonly<{ equipements: readonly EquipementEnregistre[]; sortie: Sortie | null }>) {
  const { eauLitres, vivresKcal } = totaux(equipements);
  return (
    <details className="rounded border p-3">
      <summary className="cursor-pointer font-bold">Voir les données sources et la règle de calcul</summary>
      <div className="mt-3 flex flex-col gap-3">
        <TableLignes legende="Données sources : l'équipement que tu as saisi" lignes={equipements} />
        <p>
          Total compté : {eauLitres} L d&apos;eau et {vivresKcal} kcal de vivres.
        </p>
        <h3 className="font-bold">Règle de calcul</h3>
        <ul className="list-disc pl-6">
          <li>Eau et vivres comptés : somme des quantités des lignes opérationnelles de la catégorie.</li>
          <li>
            Besoins : consommation par heure × durée × marge de sécurité {MARGE_SECURITE} (eau arrondie au dixième
            supérieur, vivres au kcal supérieur). Par heure :{" "}
            {DIFFICULTES.map((d) => `${d} ${BESOINS_PAR_HEURE[d].eauLitres} L et ${BESOINS_PAR_HEURE[d].vivresKcal} kcal`).join(" ; ")}.
          </li>
          <li>
            PRÊT À PARTIR seulement si l&apos;eau et les vivres couvrent les besoins, qu&apos;il y a un moyen de
            communication et un équipement de sécurité opérationnels, qu&apos;aucune ligne n&apos;est hors service et que
            chaque batterie (charge × autonomie) tient la durée × {MARGE_SECURITE}.
          </li>
          <li>
            Contrôle : deux lignes de même catégorie et de même nom (casse, accents et ponctuation ignorés) forment un
            doublon probable. La correction garde la ligne saisie en dernier, la plus à jour, et retire les autres.
          </li>
        </ul>
        <Calcul sortie={sortie} />
      </div>
    </details>
  );
}
