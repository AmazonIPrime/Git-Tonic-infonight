import { useSyncExternalStore } from "react";
import { formaterHorodatage } from "@/lib/domain/qg";

/** Contact d'urgence saisi par l'explorateur : prévenu par SMS depuis l'écran « Tout va bien ? ». */
export type ContactUrgence = { nom: string; telephone: string };

/** Position du téléphone au moment de l'alerte, pour prévenir les secours. */
export type PositionAlerte = { latitude: number; longitude: number };

export const CLE_CONTACTS = "qg-contacts-urgence";
const abonnes = new Set<() => void>();
/** Repli quand le stockage est refusé (navigation privée) : les contacts valent pour cette page seulement. */
let contactsDeRepli: ContactUrgence[] = [];
/** Dernière valeur brute lue et contacts analysés : useSyncExternalStore exige la même référence tant que rien n'a changé. */
let brutConnu: string | null = null;
let contactsParses: ContactUrgence[] = [];

/** Un contact n'est valable que si son nom et son téléphone sont remplis. */
export function estContactUrgence(valeur: unknown): valeur is ContactUrgence {
  if (typeof valeur !== "object" || valeur === null) return false;
  const { nom, telephone } = valeur as Partial<ContactUrgence>;
  return typeof nom === "string" && nom.trim() !== "" && typeof telephone === "string" && telephone.trim() !== "";
}

/** Un téléphone doit contenir au moins 6 chiffres : les lettres isolées ne préviennent personne. */
export function telephoneValide(telephone: string): boolean {
  return telephone.replace(/\D/g, "").length >= 6;
}

/** Numéro tel qu'attendu dans un lien sms: : sans espaces. */
export function numeroSms(telephone: string): string {
  return telephone.replace(/\s+/g, "");
}

export function lienSms(contact: ContactUrgence, message: string): string {
  return `sms:${numeroSms(contact.telephone)}?body=${encodeURIComponent(message)}`;
}

/** Message prérempli du SMS d'urgence : le dernier signe de vie et, si le téléphone l'a donnée, la position. */
export function composerMessageUrgence(dernierSigneMs: number, position: PositionAlerte | null): string {
  const dernierSigne = formaterHorodatage(new Date(dernierSigneMs), { jour: true });
  const texte = `Je suis seul dans le désert et je n'ai pas donné signe de vie depuis le ${dernierSigne} (heure du téléphone). Si tu reçois ce message, préviens les secours.`;
  return position ? `${texte} Ma position : ${position.latitude.toFixed(4)}, ${position.longitude.toFixed(4)}.` : texte;
}

function analyser(brut: string | null): ContactUrgence[] {
  if (brut === null) return [];
  try {
    const parses: unknown = JSON.parse(brut);
    return Array.isArray(parses) ? parses.filter(estContactUrgence) : [];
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
}

/** Ajoute le contact saisi ; renvoie false si le nom ou le téléphone est vide ou trop court. */
export function ajouterContactUrgence(nom: string, telephone: string): boolean {
  const contact = { nom: nom.trim(), telephone: telephone.trim() };
  if (!estContactUrgence(contact) || !telephoneValide(contact.telephone)) return false;
  enregistrer([...lireContactsUrgence(), contact]);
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

/** Contacts suivis par tous les composants qui les lisent ; liste vide au rendu serveur. */
export function useContactsUrgence(): ContactUrgence[] {
  return useSyncExternalStore(sAbonner, lireContactsUrgence, () => []);
}
