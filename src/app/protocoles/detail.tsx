import Link from "next/link";
import type { ExecutionEnregistree, ProtocoleEnregistre } from "@/lib/data/protocoles";
import { REMARQUE_MAX, SEPARATEUR_IDS, formaterDate, libellePeriodicite } from "@/lib/domain/protocoles";
import { archiver, executer, supprimer } from "./actions";
import { BoutonEnvoi } from "./bouton-envoi";
import { FormulaireProtocole } from "./formulaire";
import { BOUTON, CHAMP } from "./styles";

const CHOIX = "flex flex-1 items-center gap-2 rounded border-2 p-3 font-bold";

function Historique({ executions }: Readonly<{ executions: ExecutionEnregistree[] }>) {
  return (
    <section>
      <h2 className="text-xl font-bold">Historique</h2>
      {executions.length === 0 && <p>Aucune exécution enregistrée.</p>}
      <ul>
        {executions.map((x) => (
          <li key={x.id} className="border-b py-2">
            <p>
              {formaterDate(x.date)} : <strong>{x.conforme ? "CONFORME" : "NON CONFORME"}</strong>
            </p>
            <ul className="list-disc pl-6">
              {x.nonConformes.map((e, rang) => (
                <li key={`${rang}-${e.libelle}`}>
                  {e.libelle}
                  {e.remarque && ` : ${e.remarque}`}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Champs nommés par identifiant d'étape : une modification du protocole entre-temps est détectée, jamais mal rattachée. */
function FormulaireExecution({ protocole, erreur }: Readonly<{ protocole: ProtocoleEnregistre; erreur: string | null }>) {
  return (
    <form action={executer} className="flex flex-col gap-4">
      <h2 className="text-xl font-bold">Exécuter le protocole</h2>
      {erreur && <p role="alert">{erreur}</p>}
      <input type="hidden" name="protocole" value={protocole.id} />
      <input type="hidden" name="etapes" value={protocole.etapes.map((e) => e.id).join(SEPARATEUR_IDS)} />
      {protocole.etapes.map((e, rang) => (
        <fieldset key={e.id} className="flex flex-col gap-2 rounded border p-3">
          <legend className="font-bold">
            {rang + 1}. {e.libelle}
          </legend>
          {e.critere && <p>Critère : {e.critere}</p>}
          <div className="flex gap-2">
            <label className={CHOIX}>
              <input type="radio" name={`etat-${e.id}`} value="conforme" required /> Conforme
            </label>
            <label className={CHOIX}>
              <input type="radio" name={`etat-${e.id}`} value="non_conforme" /> Non conforme
            </label>
          </div>
          <label>
            Remarque (facultative)
            <input className={CHAMP} name={`remarque-${e.id}`} maxLength={REMARQUE_MAX} />
          </label>
        </fieldset>
      ))}
      <BoutonEnvoi enCours="Enregistrement…">Enregistrer l&apos;exécution</BoutonEnvoi>
    </form>
  );
}

/** Archiver range le protocole (hors liste et hors retards) ; réactiver le remet en service. */
function FormulaireArchivage({ protocole }: Readonly<{ protocole: ProtocoleEnregistre }>) {
  return (
    <form action={archiver} className="flex flex-col gap-2">
      <input type="hidden" name="protocole" value={protocole.id} />
      <input type="hidden" name="archive" value={protocole.archive ? "non" : "oui"} />
      {protocole.archive ? (
        <BoutonEnvoi enCours="Réactivation…">Réactiver ce protocole</BoutonEnvoi>
      ) : (
        <>
          <p>Plus besoin de ce protocole ? Archivé, il sort de la liste et des retards ; son historique reste consultable.</p>
          <BoutonEnvoi enCours="Archivage…">Archiver ce protocole</BoutonEnvoi>
        </>
      )}
    </form>
  );
}

/** erreur : raison du refus de la dernière exécution, ou null. */
type Proprietes = { protocole: ProtocoleEnregistre; executions: ExecutionEnregistree[]; erreur: string | null };

export function DetailProtocole({ protocole, executions, erreur }: Readonly<Proprietes>) {
  return (
    <div className="flex flex-col gap-8">
      <Link href="/protocoles" className={`${BOUTON} block text-center`}>
        Retour à la liste
      </Link>
      <section>
        <h2 className="text-xl font-bold">{protocole.nom}</h2>
        <p>
          {protocole.categorie}, {libellePeriodicite(protocole.periodiciteJours).toLowerCase()}.
        </p>
        {protocole.archive && <p className="font-bold">Protocole archivé : il n&apos;est plus à exécuter.</p>}
      </section>

      {protocole.archive ? <FormulaireArchivage protocole={protocole} /> : <FormulaireExecution protocole={protocole} erreur={erreur} />}

      <Historique executions={executions} />

      {!protocole.archive && (
        <>
          <details>
            <summary>Modifier ce protocole</summary>
            <p className="my-2">
              Une étape retirée ou retouchée qui a déjà été exécutée est archivée : l&apos;historique garde son libellé
              d&apos;origine.
            </p>
            <FormulaireProtocole protocole={protocole} />
          </details>
          <details>
            <summary>Archiver ce protocole</summary>
            <FormulaireArchivage protocole={protocole} />
          </details>
        </>
      )}

      <details>
        <summary>Supprimer ce protocole et son historique</summary>
        <form action={supprimer} className="mt-2">
          <input type="hidden" name="protocole" value={protocole.id} />
          <button className={`${BOUTON} border-red-600`}>Confirmer la suppression</button>
        </form>
      </details>
    </div>
  );
}
