import { connection } from "next/server";
import { ControlePaquetage } from "@/defis/data-detective/controle-paquetage";
import { TirageVerifications } from "@/defis/ux/tirage-verifications";
import { listerEquipements, type EquipementEnregistre } from "@/lib/data/sortie";
import { CATEGORIES, DIFFICULTES, DUREE_MAX_HEURES, evaluerPaquetage, LIBELLE_CATEGORIE, LIBELLE_DIFFICULTE, lireSortie, QUANTITE_MAX } from "@/lib/domain/sortie";
import { ajouter, supprimer } from "./actions";

const CHAMP = "block w-full rounded border p-3 bg-background";
const BOUTON = "rounded border-2 px-4 py-3 font-bold";

function Verdict({ equipements, heures, difficulte }: Readonly<{ equipements: EquipementEnregistre[]; heures?: string | string[]; difficulte?: string | string[] }>) {
  const sortie = lireSortie(heures, difficulte);
  if (!sortie) return <p>Indique la durée et la difficulté pour savoir si tu es prêt.</p>;
  const { pret, problemes, besoins } = evaluerPaquetage(equipements, sortie.heures, sortie.difficulte);
  return (
    <section aria-label="Verdict" className="rounded border-4 p-4">
      <p className="text-2xl font-bold">{pret ? "PRÊT À PARTIR" : "PAS PRÊT"}</p>
      <p>
        Besoins pour {sortie.heures} h (difficulté {LIBELLE_DIFFICULTE[sortie.difficulte]}) : {besoins.eauLitres} L d&apos;eau, {besoins.vivresKcal} kcal.
      </p>
      <ul className="list-disc pl-6">
        {problemes.map((p, rang) => (
          <li key={`${rang}-${p}`}>{p}</li>
        ))}
      </ul>
    </section>
  );
}

export async function ContenuSortie({ searchParams }: Readonly<{ searchParams: PageProps<"/sortie">["searchParams"] }>) {
  await connection();
  const { heures, difficulte, erreur } = await searchParams;
  const equipements = listerEquipements();
  return (
    <div className="mt-4 flex max-w-md flex-col gap-8">
      <form className="flex flex-col gap-3">
        <label>
          Durée (heures)
          <input className={CHAMP} name="heures" type="number" min="0.5" max={DUREE_MAX_HEURES} step="0.5" required defaultValue={heures} />
        </label>
        <label>
          Difficulté
          <select className={CHAMP} name="difficulte" defaultValue={difficulte}>
            {DIFFICULTES.map((d) => (
              <option key={d} value={d}>
                {LIBELLE_DIFFICULTE[d]}
              </option>
            ))}
          </select>
        </label>
        <button className={BOUTON}>Vérifier</button>
      </form>

      <Verdict equipements={equipements} heures={heures} difficulte={difficulte} />

      <TirageVerifications searchParams={searchParams} />

      <ControlePaquetage searchParams={searchParams} />

      <section>
        <h2 className="text-xl font-bold">Mon équipement</h2>
        {equipements.length === 0 && <p>Aucun équipement saisi.</p>}
        <ul>
          {equipements.map((e) => (
            <li key={e.id} className="flex items-center justify-between gap-3 border-b py-2">
              <span>
                {e.nom} ({LIBELLE_CATEGORIE[e.categorie]}) : {e.quantite}
                {e.batterie === null ? "" : `, batterie ${e.batterie} %`}
                {e.operationnel ? "" : ", HORS SERVICE"}
              </span>
              <form action={supprimer}>
                <input type="hidden" name="id" value={e.id} />
                <button className={BOUTON} aria-label={`Retirer ${e.nom}`}>Retirer</button>
              </form>
            </li>
          ))}
        </ul>
      </section>

      <form action={ajouter} className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">Ajouter un équipement</h2>
        {erreur === "saisie" && (
          <p role="alert">
            Saisie refusée : batterie et autonomie vont ensemble, et la quantité est limitée à {QUANTITE_MAX.eau} L d&apos;eau,{" "}
            {QUANTITE_MAX.vivres} kcal ou {QUANTITE_MAX.technique} unités ({QUANTITE_MAX.communication} pour la communication et la sécurité).
          </p>
        )}
        <input type="hidden" name="heures" value={typeof heures === "string" ? heures : ""} />
        <input type="hidden" name="difficulte" value={typeof difficulte === "string" ? difficulte : ""} />
        <input type="hidden" name="apresErreur" value={erreur === "saisie" ? "1" : ""} />
        <label>
          Nom
          <input className={CHAMP} name="nom" required maxLength={80} />
        </label>
        <label>
          Catégorie
          <select className={CHAMP} name="categorie">
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {LIBELLE_CATEGORIE[c]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Quantité (litres pour l&apos;eau, kcal pour les vivres, unités sinon)
          <input className={CHAMP} name="quantite" type="number" min="0.01" step="any" required />
        </label>
        <label>
          Batterie (%), si l&apos;équipement en a une
          <input className={CHAMP} name="batterie" type="number" min="0" max="100" />
        </label>
        <label>
          Autonomie à pleine charge (heures)
          <input className={CHAMP} name="autonomie" type="number" min="0.1" step="0.1" />
        </label>
        <label className="flex gap-3">
          <input name="operationnel" type="checkbox" /> Testé et opérationnel
        </label>
        <button className={BOUTON}>Ajouter</button>
      </form>
    </div>
  );
}
