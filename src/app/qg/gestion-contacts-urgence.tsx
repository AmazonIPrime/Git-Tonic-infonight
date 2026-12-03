"use client";

import { useState, type SubmitEvent } from "react";
import { creerChoixMemorise, useChoixMemorise } from "./choix-memorise";
import {
  ajouterContactUrgence,
  retirerContactUrgence,
  useContactsUrgence,
  type ContactUrgence,
} from "./contacts-urgence";

/** Choix mémorisé : les SMS d'urgence sont proposés sur l'écran « Tout va bien ? ». */
export const CLE_CONTACTS_ACTIFS = "qg-contacts-urgence-actifs";
const choixContactsActifs = creerChoixMemorise(CLE_CONTACTS_ACTIFS);

/** Contacts à prévenir sur l'écran « Tout va bien ? » : seulement si l'option est active et qu'il en existe. */
export function useContactsUrgencePourAlerte(): ContactUrgence[] {
  const contacts = useContactsUrgence();
  const actifs = useChoixMemorise(choixContactsActifs);
  return actifs ? contacts : [];
}

const AUCUN = "Ajoute d'abord un contact : sans numéro, personne ne peut être prévenu.";
const AJOUTE = "Contact ajouté : il sera proposé sur l'écran « Tout va bien ? ».";
const REFUSE = "Nom et téléphone obligatoires (au moins 6 chiffres).";

/** Saisie et retrait des contacts d'urgence, et l'option qui les active sur l'écran « Tout va bien ? ». */
export function GestionContactsUrgence() {
  const contacts = useContactsUrgence();
  const actifs = useChoixMemorise(choixContactsActifs);
  const [nom, setNom] = useState("");
  const [telephone, setTelephone] = useState("");
  const [message, setMessage] = useState("");

  function ajouter(evenement: SubmitEvent) {
    evenement.preventDefault();
    if (!ajouterContactUrgence(nom, telephone)) {
      setMessage(REFUSE);
      return;
    }
    setNom("");
    setTelephone("");
    setMessage(AJOUTE);
  }

  function basculer() {
    if (!contacts.length && !actifs) {
      setMessage(AUCUN);
      return;
    }
    choixContactsActifs.ecrire(!actifs);
    setMessage("");
  }

  function retirer(contact: ContactUrgence) {
    retirerContactUrgence(contact);
    setMessage("");
  }

  return (
    <section aria-label="Contacts d'urgence" className="flex flex-col gap-3">
      <h3 className="text-xl font-bold">Contacts d&apos;urgence</h3>
      <p>
        Quand l&apos;écran « Tout va bien ? » s&apos;affiche, propose d&apos;envoyer un SMS tout prêt (dernier signe de vie,
        position si le téléphone la donne) aux contacts de ton choix.
      </p>
      <button type="button" onClick={basculer} className="w-full rounded border-4 px-4 py-4 text-xl font-bold">
        {actifs ? "Ne plus proposer les SMS d'urgence" : "Proposer les SMS d'urgence sur l'écran d'alerte"}
      </button>
      {contacts.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {contacts.map((contact) => (
            <li key={`${contact.nom}-${contact.telephone}`} className="flex flex-wrap items-center justify-between gap-2">
              <span>
                {contact.nom} — {contact.telephone}
              </span>
              <button type="button" onClick={() => retirer(contact)} className="rounded border-2 px-4 py-2">
                Retirer {contact.nom}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p>Aucun contact pour l&apos;instant.</p>
      )}
      <form onSubmit={ajouter} className="flex flex-col gap-2">
        <label>
          Nom
          <input
            type="text"
            name="nom"
            value={nom}
            onChange={(e) => setNom(e.target.value)}
            className="w-full rounded border-2 px-4 py-2"
          />
        </label>
        <label>
          Téléphone
          <input
            type="tel"
            name="telephone"
            value={telephone}
            onChange={(e) => setTelephone(e.target.value)}
            className="w-full rounded border-2 px-4 py-2"
          />
        </label>
        <button type="submit" className="rounded border-4 px-4 py-4 text-xl font-bold">
          Ajouter le contact
        </button>
      </form>
      <p>{message}</p>
    </section>
  );
}
