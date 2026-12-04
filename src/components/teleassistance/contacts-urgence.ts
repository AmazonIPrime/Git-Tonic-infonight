import { useSyncExternalStore } from "react";
import { formaterHorodatage } from "@/lib/domain/qg";
import { BORNES_ENVOI, type ContactUrgenceQg } from "@/lib/domain/qg-contrat";
import { NOM_CONTACT_MAX, telephoneValide } from "@/lib/domain/qg-validation";

/** Contact d'urgence saisi par l'explorateur : prévenu par SMS depuis les écrans d'alerte, et connu du QG. */
export type ContactUrgence = ContactUrgenceQg;

/** Position du téléphone au moment de l'alerte, pour prévenir les secours. */
export type PositionAlerte = { latitude: number; longitude: number };

export const CLE_CONTACTS = "qg-contacts-urgence";
const abonnes = new Set<() => void>();
/** Repli quand le stockage est refusé (navigation privée) : les contacts valent pour cette page seulement. */
let contactsDeRepli: ContactUrgence[] = [];
/** Dernière valeur brute lue et contacts analysés : useSyncExternalStore exige la même référence tant que rien n'a changé. */
let brutConnu: string | null = null;
let contactsParses: ContactUrgence[] = [];
/** La dernière liste n'a pas pu partir au QG (réseau) : à renvoyer au prochain tour. */
let aSynchroniser = false;

/** Un contact n'est valable que si son nom (60 caractères au plus) et son téléphone (6 chiffres au moins) le sont. */
export function estContactUrgence(valeur: unknown): valeur is ContactUrgence {
  if (typeof valeur !== "object" || valeur === null) return false;
  const { nom, telephone } = valeur as Partial<ContactUrgence>;
  if (typeof nom !== "string" || typeof telephone !== "string") return false;
  const n = nom.trim();
  return n !== "" && n.length <= NOM_CONTACT_MAX && telephoneValide(telephone.trim());
}

/** Numéro tel qu'attendu dans un lien sms: : sans espaces. */
export function numeroSms(telephone: string): string {
  return telephone.replace(/\s+/g, "");
}

export function lienSms(contact: ContactUrgence, message: string): string {
  return `sms:${numeroSms(contact.telephone)}?body=${encodeURIComponent(message)}`;
}

function avecPosition(texte: string, position: PositionAlerte | null): string {
  return position ? `${texte} Ma position : ${position.latitude.toFixed(4)}, ${position.longitude.toFixed(4)}.` : texte;
}

/** Message prérempli du SMS d'urgence : le dernier signe de vie et, si le téléphone l'a donnée, la position. */
export function composerMessageUrgence(dernierSigneMs: number, position: PositionAlerte | null): string {
  const dernierSigne = formaterHorodatage(new Date(dernierSigneMs), { jour: true });
  return avecPosition(
    `Je suis seul dans le désert et je n'ai pas donné signe de vie depuis le ${dernierSigne} (heure du téléphone). Si tu reçois ce message, préviens les secours.`,
    position,
  );
}

/** SMS d'un SOS déclenché par l'explorateur. */
export function composerMessageSos(dateMs: number, position: PositionAlerte | null): string {
  const quand = formaterHorodatage(new Date(dateMs), { jour: true });
  return avecPosition(`SOS : j'ai besoin d'aide, envoyé le ${quand} (heure du téléphone). Préviens les secours.`, position);
}

/** SMS d'une chute restée sans réponse. */
export function composerMessageChute(dateMs: number, position: PositionAlerte | null): string {
  const quand = formaterHorodatage(new Date(dateMs), { jour: true });
  return avecPosition(
    `Mon téléphone a détecté une chute le ${quand} (heure du téléphone) et je n'ai pas répondu. Si tu reçois ce message, préviens les secours.`,
    position,
  );
}

function analyser(brut: string | null): ContactUrgence[] {
  if (brut === null) return [];
  try {
    const parses: unknown = JSON.parse(brut);
    return Array.isArray(parses) ? parses.filter(estContactUrgence).slice(0, BORNES_ENVOI.contactsMax) : [];
  } catch {
    return [];
  }
}

/** Liste des contacts du téléphone ; les entrées abîmées sont ignorées. */
export function lireContactsUrgence(): ContactUrgence[] {
  let brut: string | null;
  try {
    brut = localStorage.getItem(CLE_CONTACTS);
  } catch {
    return contactsDeRepli;
  }
  if (brut === brutConnu) return contactsParses;
  brutConnu = brut;
  contactsParses = analyser(brut);
  return contactsParses;
}

/**
 * Envoie la liste complète au QG (PUT /api/qg/contacts), au mieux : sans réseau, elle repartira au prochain tour de la
 * télé-assistance. Renvoie vrai si le QG l'a reçue.
 */
export async function synchroniserContacts(): Promise<boolean> {
  try {
    const reponse = await fetch("/api/qg/contacts", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contacts: lireContactsUrgence() }),
      cache: "no-store",
    });
    // 400 : liste refusée par le serveur, la renvoyer ne changerait rien.
    aSynchroniser = !reponse.ok && reponse.status !== 400;
  } catch {
    aSynchroniser = true;
  }
  return !aSynchroniser;
}

export function contactsASynchroniser(): boolean {
  return aSynchroniser;
}

function notifierContacts() {
  for (const rappel of abonnes) rappel();
}

function enregistrer(contacts: ContactUrgence[]) {
  try {
    localStorage.setItem(CLE_CONTACTS, JSON.stringify(contacts));
  } catch {
    contactsDeRepli = contacts;
    contactsParses = contacts;
  }
  notifierContacts();
  void synchroniserContacts();
}

/** Ajoute le contact saisi ; renvoie false s'il est invalide ou si la liste est pleine (10 contacts). */
export function ajouterContactUrgence(nom: string, telephone: string): boolean {
  const contact = { nom: nom.trim(), telephone: telephone.trim() };
  const contacts = lireContactsUrgence();
  if (!estContactUrgence(contact) || contacts.length >= BORNES_ENVOI.contactsMax) return false;
  enregistrer([...contacts, contact]);
  return true;
}

export function retirerContactUrgence(contact: ContactUrgence) {
  enregistrer(lireContactsUrgence().filter((c) => c.nom !== contact.nom || c.telephone !== contact.telephone));
}

function sAbonner(rappel: () => void) {
  abonnes.add(rappel);
  globalThis.addEventListener("storage", rappel);
  return () => {
    abonnes.delete(rappel);
    globalThis.removeEventListener("storage", rappel);
  };
}

/** Liste vide du rendu serveur : toujours la même référence (sinon React boucle à l'hydratation). */
const AUCUN_CONTACT: ContactUrgence[] = [];

/** Contacts suivis par tous les composants qui les lisent ; liste vide au rendu serveur. */
export function useContactsUrgence(): ContactUrgence[] {
  return useSyncExternalStore(sAbonner, lireContactsUrgence, () => AUCUN_CONTACT);
}
