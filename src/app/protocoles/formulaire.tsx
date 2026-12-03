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
  valeursDe,
  type EtatSaisie,
} from "@/lib/domain/protocoles";
import type { ProtocoleEnregistre } from "@/lib/data/protocoles";
import { creer, modifier } from "./actions";
import { BoutonEnvoi } from "./bouton-envoi";
import { CHAMP } from "./styles";

/** Réponse de l'action et numéro de la réponse (0 : rien envoyé). */
type Reponse = { etat: EtatSaisie; numero: number };
type ActionSaisie = (etat: EtatSaisie, formData: FormData) => Promise<EtatSaisie>;

/** Numérote les réponses. Une création réussie redirige : la promesse est alors rejetée et Next fait la navigation. */
function numeroter(action: ActionSaisie) {
  return async (precedente: Reponse, formData: FormData): Promise<Reponse> => ({
    etat: await action(precedente.etat, formData),
    numero: precedente.numero + 1,
  });
}

const MODES = {
  creation: {
    envoyer: numeroter(creer),
    titre: "Nouveau protocole",
    refus: "Protocole non créé.",
    bouton: "Créer le protocole",
    enCours: "Création…",
  },
  modification: {
    envoyer: numeroter(modifier),
    titre: "Modifier le protocole",
    refus: "Protocole non modifié.",
    bouton: "Enregistrer les modifications",
    enCours: "Enregistrement…",
  },
};

/**
 * Création (sans protocole) ou modification d'un protocole. Saisie refusée : le formulaire revient avec le texte tapé
 * et la raison du refus. Champs non contrôlés, remontés à chaque réponse (clé = numéro) avec les valeurs renvoyées :
 * la remise à zéro automatique de React après un envoi ne rétablit pas toujours la valeur d'un <select>.
 */
export function FormulaireProtocole({ protocole }: Readonly<{ protocole?: ProtocoleEnregistre }>) {
  const mode = MODES[protocole ? "modification" : "creation"];
  const [{ etat, numero }, envoyer] = useActionState(mode.envoyer, {
    etat: { erreur: null, valeurs: protocole ? valeursDe(protocole) : VALEURS_VIDES },
    numero: 0,
  });
  const { valeurs } = etat;
  return (
    <form key={numero} action={envoyer} className="flex flex-col gap-3">
      <h2 className="text-xl font-bold">{mode.titre}</h2>
      {etat.erreur && (
        <p role="alert">
          {mode.refus} {ERREURS_SAISIE[etat.erreur]}
        </p>
      )}
      {numero > 0 && !etat.erreur && <p role="status">Modifications enregistrées.</p>}
      {protocole && <input type="hidden" name="protocole" value={protocole.id} />}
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
      <BoutonEnvoi enCours={mode.enCours}>{mode.bouton}</BoutonEnvoi>
    </form>
  );
}
