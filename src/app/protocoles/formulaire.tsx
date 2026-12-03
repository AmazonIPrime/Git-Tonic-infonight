"use client";

import { useActionState } from "react";
import {
  CATEGORIES,
  ERREURS_SAISIE,
  ETAPES_MAX,
  NOM_MAX,
  PERIODICITE_MAX_JOURS,
  SEPARATEUR_CRITERE,
  VALEURS_VIDES,
  type EtatSaisie,
} from "@/lib/domain/protocoles";
import { creer } from "./actions";
import { BoutonEnvoi } from "./bouton-envoi";
import { CHAMP } from "./styles";

/** Réponse de l'action et numéro de la réponse. */
type Reponse = { etat: EtatSaisie; numero: number };

const REPONSE_INITIALE: Reponse = { etat: { erreur: null, valeurs: VALEURS_VIDES }, numero: 0 };

/** Une réussite redirige : la promesse de l'action est alors rejetée et Next fait la navigation. */
async function envoyerA(precedente: Reponse, formData: FormData): Promise<Reponse> {
  return { etat: await creer(precedente.etat, formData), numero: precedente.numero + 1 };
}

/**
 * Création d'un protocole. Saisie refusée : le formulaire revient avec le texte tapé et la raison du refus.
 * Champs non contrôlés, remontés à chaque réponse (clé = numéro) avec les valeurs renvoyées : la remise à zéro
 * automatique de React après un envoi ne rétablit pas toujours la valeur d'un <select>.
 */
export function FormulaireProtocole() {
  const [{ etat, numero }, envoyer] = useActionState(envoyerA, REPONSE_INITIALE);
  const { valeurs } = etat;
  return (
    <form key={numero} action={envoyer} className="flex flex-col gap-3">
      <h2 className="text-xl font-bold">Nouveau protocole</h2>
      {etat.erreur && <p role="alert">Protocole non créé. {ERREURS_SAISIE[etat.erreur]}</p>}
      <label>
        Nom
        <input className={CHAMP} name="nom" required maxLength={NOM_MAX} defaultValue={valeurs.nom} />
      </label>
      <label>
        Catégorie
        <select className={CHAMP} name="categorie" defaultValue={valeurs.categorie}>
          {CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <label>
        Tous les combien de jours ? (vide si ponctuel)
        <input
          className={CHAMP}
          name="periodicite"
          type="number"
          min="1"
          max={PERIODICITE_MAX_JOURS}
          step="1"
          defaultValue={valeurs.periodicite}
        />
      </label>
      <label>
        Étapes : une par ligne, {ETAPES_MAX} au plus. Critère de conformité facultatif après « {SEPARATEUR_CRITERE} ».
        <textarea
          className={CHAMP}
          name="etapes"
          rows={6}
          required
          placeholder={`Mesurer la tension ${SEPARATEUR_CRITERE} tension ≥ 12 V`}
          defaultValue={valeurs.etapes}
        />
      </label>
      <BoutonEnvoi enCours="Création…">Créer le protocole</BoutonEnvoi>
    </form>
  );
}
