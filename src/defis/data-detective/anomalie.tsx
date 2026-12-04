import type { EquipementEnregistre } from "@/lib/data/sortie";
import { decider } from "./actions";
import type { Decision } from "./decisions";
import { ecarts, MOTIF_MAX, rejouer, type Anomalie, type Sortie } from "./doublons";
import { Comparaison, libelleVerdict, TableLignes } from "./tableaux";

const BOUTON = "rounded border-2 px-4 py-3 font-bold";

type Props = Readonly<{
  anomalie: Anomalie;
  equipements: readonly EquipementEnregistre[];
  sortie: Sortie | null;
  /** Dernière décision prise sur cette anomalie, si elle a été laissée à vérifier. */
  attente: Decision | undefined;
  refus: boolean;
}>;

export function CarteAnomalie({ anomalie, equipements, sortie, attente, refus }: Props) {
  const { conservee, lignes, retirees, signature } = anomalie;
  const titre = `Doublon probable : ${conservee.nom} (${conservee.categorie}), ${lignes.length} lignes`;
  const { avant, apres } = rejouer(equipements, anomalie, sortie);
  const differences = ecarts(anomalie);
  return (
    <article aria-label={titre} className="flex flex-col gap-3 rounded border-2 p-3">
      <h3 className="font-bold">{titre}</h3>
      {attente && (
        <p>
          <strong>À vérifier</strong> depuis le {attente.date} (UTC). Motif : {attente.motif}
        </p>
      )}
      <TableLignes legende="Lignes concernées" lignes={lignes} />
      {differences.length > 0 && (
        <p>
          <strong>Ces lignes diffèrent ({differences.join(", ")}).</strong> La correction ne garde que la ligne n°{" "}
          {conservee.id}, la plus récente : vérifie sur place avant d&apos;accepter.
        </p>
      )}
      {avant.verdict && apres.verdict && avant.verdict.pret !== apres.verdict.pret && (
        <p className="rounded border-4 p-3 font-bold">
          Ce doublon change le verdict : {libelleVerdict(avant)} avec toutes les lignes, {libelleVerdict(apres)} sans le
          doublon. Vérifie sur place avant de partir.
        </p>
      )}
      <details>
        <summary className="cursor-pointer font-bold">Rejouer sans le doublon et comparer</summary>
        <p className="my-2">
          Correction proposée : garder la ligne n° {conservee.id} et retirer {retirees.map((l) => `la ligne n° ${l.id}`).join(", ")}.
        </p>
        <Comparaison avant={avant} apres={apres} />
      </details>
      <form action={decider} className="flex flex-col gap-3">
        <input type="hidden" name="signature" value={signature} />
        <input type="hidden" name="heures" value={sortie?.heures ?? ""} />
        <input type="hidden" name="difficulte" value={sortie?.difficulte ?? ""} />
        <input type="hidden" name="refus" value={refus ? "oui" : ""} />
        <label>
          Motif de ta décision
          <textarea name="motif" required maxLength={MOTIF_MAX} className="block w-full rounded border p-3 bg-background" />
        </label>
        <button name="choix" value="corrigee" className={BOUTON}>Accepter la correction</button>
        <button name="choix" value="a_verifier" className={BOUTON}>Laisser à vérifier</button>
      </form>
    </article>
  );
}
