import Link from "next/link";
import type { ProtocoleResume } from "@/lib/data/protocoles";
import {
  CATEGORIES,
  ETAPES_MAX,
  NOM_MAX,
  PERIODICITE_MAX_JOURS,
  SEPARATEUR_CRITERE,
  estUrgent,
  libelleEcheance,
  libellePeriodicite,
  trierParEcheance,
  type Statut,
} from "@/lib/domain/protocoles";
import { creer } from "./actions";
import { BoutonEnvoi } from "./bouton-envoi";
import { BOUTON, CHAMP } from "./styles";

const CADRE: Record<Statut, string> = {
  en_retard: "border-4 border-red-600",
  a_refaire: "border-4 border-red-600",
  aujourdhui: "border-4 border-orange-500",
  jamais_fait: "border-2",
  a_venir: "border",
  termine: "border opacity-70",
};

function dernierResultat(p: ProtocoleResume): string {
  if (p.derniereExecution === null) return " Jamais exécuté.";
  return p.dernierConforme ? " Dernière exécution conforme." : " Dernière exécution NON CONFORME.";
}

export function ListeProtocoles({ protocoles, maintenant }: Readonly<{ protocoles: ProtocoleResume[]; maintenant: Date }>) {
  if (protocoles.length === 0) {
    return <p>Aucun protocole pour l&apos;instant : crée le premier avec le formulaire ci-dessous.</p>;
  }
  const tries = trierParEcheance(protocoles, maintenant);
  const urgents = tries.filter((p) => estUrgent(p.echeance)).length;
  return (
    <section aria-label="Protocoles" className="flex flex-col gap-3">
      {urgents > 0 && (
        <p role="alert" className="rounded border-4 border-red-600 p-3 text-xl font-bold">
          {urgents === 1 ? "1 protocole en retard ou à refaire" : `${urgents} protocoles en retard ou à refaire`}
        </p>
      )}
      <ul className="flex flex-col gap-3">
        {tries.map((p) => (
          <li key={p.id} className={`rounded p-3 ${CADRE[p.echeance.statut]}`}>
            <p className="text-lg font-bold">{p.nom}</p>
            <p className={estUrgent(p.echeance) ? "font-bold text-red-600" : ""}>{libelleEcheance(p.echeance)}</p>
            <p>
              {p.categorie}, {libellePeriodicite(p.periodiciteJours).toLowerCase()}, {p.nombreEtapes} étape(s).
              {dernierResultat(p)}
            </p>
            <Link href={`/protocoles?protocole=${p.id}`} className={`${BOUTON} mt-2 block text-center`}>
              Exécuter {p.nom}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** erreur : message de refus de la saisie précédente, ou null. */
export function FormulaireProtocole({ erreur }: Readonly<{ erreur: string | null }>) {
  return (
    <form action={creer} className="flex flex-col gap-3">
      <h2 className="text-xl font-bold">Nouveau protocole</h2>
      {erreur && <p role="alert">Protocole non créé. {erreur}</p>}
      <label>
        Nom
        <input className={CHAMP} name="nom" required maxLength={NOM_MAX} />
      </label>
      <label>
        Catégorie
        <select className={CHAMP} name="categorie">
          {CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <label>
        Tous les combien de jours ? (vide si ponctuel)
        <input className={CHAMP} name="periodicite" type="number" min="1" max={PERIODICITE_MAX_JOURS} step="1" />
      </label>
      <label>
        Étapes : une par ligne, {ETAPES_MAX} au plus. Critère de conformité facultatif après « {SEPARATEUR_CRITERE} ».
        <textarea className={CHAMP} name="etapes" rows={6} required placeholder={`Mesurer la tension ${SEPARATEUR_CRITERE} tension ≥ 12 V`} />
      </label>
      <BoutonEnvoi enCours="Création…">Créer le protocole</BoutonEnvoi>
    </form>
  );
}
