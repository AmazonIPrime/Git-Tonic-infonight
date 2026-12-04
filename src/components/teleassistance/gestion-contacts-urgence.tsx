"use client";

import { useState, type SubmitEvent } from "react";
import { creerChoixMemorise, useChoixMemorise } from "@/app/qg/choix-memorise";
import { BORNES_ENVOI } from "@/lib/domain/qg-contrat";
import { Bouton } from "@/components/ui/bouton";
import { Champ } from "@/components/ui/champ";
import {
  ajouterContactUrgence,
  retirerContactUrgence,
  useContactsUrgence,
  type ContactUrgence,
} from "./contacts-urgence";

/** Choix mémorisé : les SMS d'urgence sont proposés sur les écrans « Tout va bien ? » et « Tu es tombé ? ». */
export const CLE_CONTACTS_ACTIFS = "qg-contacts-urgence-actifs";
const choixContactsActifs = creerChoixMemorise(CLE_CONTACTS_ACTIFS);

/** Contacts à prévenir sur les écrans d'alerte : seulement si l'option est active et qu'il en existe. */
export function useContactsUrgencePourAlerte(): ContactUrgence[] {
  const contacts = useContactsUrgence();
  const actifs = useChoixMemorise(choixContactsActifs);
  return actifs ? contacts : [];
}

const AUCUN = "Ajoute d'abord un contact : sans numéro, personne ne peut être prévenu.";
const AJOUTE = "Contact ajouté, et transmis au QG dès que le réseau le permet.";
const REFUSE = `Nom (60 caractères au plus) et téléphone (au moins 6 chiffres) obligatoires, ${BORNES_ENVOI.contactsMax} contacts au plus.`;

/** Saisie et retrait des contacts d'urgence (envoyés au QG), et l'option qui les propose sur les écrans d'alerte. */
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
    <section aria-labelledby="titre-contacts" className="flex flex-col gap-4">
      <div>
        <h2 id="titre-contacts" className="text-lg font-semibold">
          Contacts d&apos;urgence
        </h2>
        <p className="mt-1 text-encre-2">
          Le QG les voit. Sur un SOS, et si tu le choisis sur « Tout va bien ? » et « Tu es tombé ? », le téléphone propose
          un SMS tout prêt (heure, position si le GPS la donne) : il reste à toucher « Envoyer ».
        </p>
      </div>
      {contacts.length > 0 ? (
        <ul className="flex flex-col divide-y divide-ligne rounded-xl border border-ligne">
          {contacts.map((contact) => (
            <li key={`${contact.nom}-${contact.telephone}`} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2">
              <span className="min-w-0">
                <span className="font-medium">{contact.nom}</span>
                <span className="block text-encre-2 tabular-nums">{contact.telephone}</span>
              </span>
              <Bouton variante="discret" onClick={() => retirer(contact)}>
                Retirer {contact.nom}
              </Bouton>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-encre-2">Aucun contact pour l&apos;instant.</p>
      )}
      <form onSubmit={ajouter} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <Champ libelle="Nom" name="nom" autoComplete="name" value={nom} onChange={(e) => setNom(e.target.value)} />
        <Champ libelle="Téléphone" name="telephone" type="tel" autoComplete="tel" value={telephone} onChange={(e) => setTelephone(e.target.value)} />
        <Bouton type="submit" variante="secondaire">
          Ajouter le contact
        </Bouton>
      </form>
      <Bouton variante="secondaire" pleineLargeur aria-pressed={actifs} onClick={basculer}>
        {actifs ? "Ne plus proposer les SMS sur les écrans d'alerte" : "Proposer les SMS sur les écrans d'alerte"}
      </Bouton>
      <p role="status" className="text-encre-2 empty:hidden">
        {message}
      </p>
    </section>
  );
}
