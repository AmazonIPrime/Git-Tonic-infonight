/**
 * Chantier C5 : validation de ce qu'envoie le téléphone de l'explorateur (routes /api/qg/*) et le QG (actions).
 * Fonctions pures : rien n'est cru sur parole, tout est borné. Les dates sont remises en ISO canonique (UTC, millisecondes)
 * pour que les comparaisons de chaînes en SQL (clôtures, purge, fenêtre de la trace) restent justes.
 */
import {
  BORNES_ENVOI,
  RAISONS_BATTEMENT,
  TYPES_EVENEMENT,
  type ActiviteEntrante,
  type BatterieEntrante,
  type BattementEntrant,
  type ContactUrgenceQg,
  type EvenementEntrant,
  type PositionEntrante,
} from "./qg-contrat";
import { PAUSE_MAX_HEURES } from "./qg-etat";

/** Résultat d'une validation par lot : `refuses` = ids lisibles mais au contenu invalide (le téléphone les jette). */
export type Tri<T> = { valides: T[]; refuses: string[] };

/** Durée maximale d'une pause demandée par l'explorateur (PAUSE_MAX_HEURES de qg-etat.ts). */
export const PAUSE_MAX_MS = PAUSE_MAX_HEURES * 3_600_000;
/** Bornes d'un contact d'urgence. */
export const NOM_CONTACT_MAX = 60;
export const CHIFFRES_TELEPHONE_MIN = 6;
export const TELEPHONE_MAX = 30;

const JOUR_MS = 86_400_000;
const MOTIF_ID = /^[A-Za-z0-9-]+$/;
const MOTIF_CLE = /^(sos|chute|relance|inactivite|vigilance|ralentissement|chaleur|silence|batterie|robot|pause|aucun):[\w:.-]{1,100}$/;

type Objet = Record<string, unknown>;

function estObjet(v: unknown): v is Objet {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function horodatage(v: unknown): number | null {
  if (typeof v !== "string" || v.trim() === "") return null;
  const t = Date.parse(v);
  return Number.isFinite(t) ? t : null;
}

function fini(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

/** Absent (undefined) ou null valent « non renseigné ». */
function absent(v: unknown): boolean {
  return v === undefined || v === null;
}

/**
 * Horodatage d'origine du téléphone, en ISO canonique. Dans le futur (horloge en avance) : ramené à l'heure de
 * réception. Plus vieux que BORNES_ENVOI.ageMaxJours : refusé (null). Illisible : null.
 */
export function normaliserDate(origine: unknown, recu: Date): string | null {
  const t = horodatage(origine);
  if (t === null) return null;
  if (t < recu.getTime() - BORNES_ENVOI.ageMaxJours * JOUR_MS) return null;
  return new Date(Math.min(t, recu.getTime())).toISOString();
}

/** Identifiant client (crypto.randomUUID du téléphone) : 8 à 64 caractères [A-Za-z0-9-]. */
export function validerIdClient(v: unknown): string | null {
  if (typeof v !== "string") return null;
  if (v.length < BORNES_ENVOI.idClientMin || v.length > BORNES_ENVOI.idClientMax) return null;
  return MOTIF_ID.test(v) ? v : null;
}

/** Position GPS réelle : latitude et longitude finies et bornées, précision positive ou inconnue, date valable. */
export function validerPosition(v: unknown, recu: Date): PositionEntrante | null {
  if (!estObjet(v)) return null;
  const { lat, lon, precisionM } = v;
  if (!fini(lat) || !fini(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  if (!absent(precisionM) && (!fini(precisionM) || precisionM < 0)) return null;
  const mesureeLe = normaliserDate(v.mesureeLe, recu);
  if (mesureeLe === null) return null;
  return { lat, lon, precisionM: fini(precisionM) ? precisionM : null, mesureeLe };
}

/** Champ optionnel : absent → null ; présent → validé, ou `undefined` s'il est invalide (l'élément est refusé). */
function optionnel<T>(v: unknown, valider: (x: unknown) => T | null): T | null | undefined {
  if (absent(v)) return null;
  return valider(v) ?? undefined;
}

function validerBatterie(v: unknown): BatterieEntrante | null {
  if (!estObjet(v) || !fini(v.niveau) || v.niveau < 0 || v.niveau > 1) return null;
  if (!absent(v.enCharge) && typeof v.enCharge !== "boolean") return null;
  return { niveau: v.niveau, enCharge: typeof v.enCharge === "boolean" ? v.enCharge : null };
}

function validerActivite(v: unknown): ActiviteEntrante | null {
  if (!estObjet(v) || typeof v.mouvement !== "boolean") return null;
  const { intensiteMax } = v;
  if (!absent(intensiteMax) && (!fini(intensiteMax) || intensiteMax < 0)) return null;
  return { mouvement: v.mouvement, intensiteMax: fini(intensiteMax) ? intensiteMax : null };
}

function estDansListe<T extends string>(liste: readonly T[], v: unknown): v is T {
  return typeof v === "string" && (liste as readonly string[]).includes(v);
}

function validerBattement(v: Objet, id: string, recu: Date): BattementEntrant | null {
  const mesureLe = normaliserDate(v.mesureLe, recu);
  if (mesureLe === null || !estDansListe(RAISONS_BATTEMENT, v.raison)) return null;
  const position = optionnel(v.position, (x) => validerPosition(x, recu));
  const batterie = optionnel(v.batterie, validerBatterie);
  const activite = optionnel(v.activite, validerActivite);
  if (position === undefined || batterie === undefined || activite === undefined) return null;
  return { id, mesureLe, raison: v.raison, position, batterie, activite };
}

/**
 * Fin de pause : après la date d'origine de l'événement, au plus PAUSE_MAX_MS plus tard. Comparée à la date ENVOYÉE
 * (pas à celle ramenée à l'heure de réception) : un téléphone dont l'horloge avance peut demander ses 12 h.
 * La fin enregistrée est ensuite décalée du même écart que la date de l'événement (envoyée puis ramenée à l'heure de
 * réception) : la pause garde la durée demandée au lieu de s'allonger de l'avance de l'horloge du téléphone.
 */
function validerJusqua(v: unknown, dateEnvoyee: unknown, dateEnregistree: string): string | null {
  const t = horodatage(v);
  const debut = horodatage(dateEnvoyee);
  if (t === null || debut === null || t <= debut || t > debut + PAUSE_MAX_MS) return null;
  return new Date(t + (Date.parse(dateEnregistree) - debut)).toISOString();
}

/** Un événement isolé (sans l'enveloppe de la requête) ; null s'il est invalide. */
export function validerEvenement(v: unknown, recu: Date): EvenementEntrant | null {
  if (!estObjet(v)) return null;
  const id = validerIdClient(v.id);
  const date = normaliserDate(v.date, recu);
  if (id === null || date === null || !estDansListe(TYPES_EVENEMENT, v.type)) return null;
  const position = optionnel(v.position, (x) => validerPosition(x, recu));
  if (position === undefined) return null;
  const jusqua = v.type === "pause" ? validerJusqua(v.jusqua, v.date, date) : null;
  if (v.type === "pause" && jusqua === null) return null;
  const cible = v.type === "sos_annule" ? optionnel(v.cible, validerIdClient) : null;
  if (cible === undefined) return null;
  return { id, type: v.type, date, position, jusqua, cible };
}

/** Enveloppe `{ <cle>: [1..max éléments] }` ; null si elle est illisible. */
function liste(corps: unknown, cle: string, max: number): unknown[] | null {
  if (!estObjet(corps)) return null;
  const elements = corps[cle];
  if (!Array.isArray(elements) || elements.length === 0 || elements.length > max) return null;
  return elements;
}

/** Trie un lot : un élément sans id lisible est ignoré (impossible de le désigner), un id au contenu invalide est refusé. */
function trier<T>(elements: readonly unknown[], valider: (v: Objet, id: string) => T | null): Tri<T> {
  const tri: Tri<T> = { valides: [], refuses: [] };
  for (const element of elements) {
    const id = estObjet(element) ? validerIdClient(element.id) : null;
    if (id === null) continue;
    const valide = valider(element as Objet, id);
    if (valide === null) tri.refuses.push(id);
    else tri.valides.push(valide);
  }
  return tri;
}

/** POST /api/qg/battement ; null = forme globale invalide (pas un objet, liste vide ou trop longue). */
export function validerRequeteBattement(corps: unknown, recu: Date): Tri<BattementEntrant> | null {
  const elements = liste(corps, "battements", BORNES_ENVOI.battementsParRequete);
  return elements && trier(elements, (v, id) => validerBattement(v, id, recu));
}

/** POST /api/qg/evenement ; null = forme globale invalide. Une pause doit finir après sa date, 12 h au plus tard. */
export function validerRequeteEvenement(corps: unknown, recu: Date): Tri<EvenementEntrant> | null {
  const elements = liste(corps, "evenements", BORNES_ENVOI.evenementsParRequete);
  return elements && trier(elements, (v) => validerEvenement(v, recu));
}

/** Un téléphone doit contenir au moins 6 chiffres : les lettres isolées ne préviennent personne. */
export function telephoneValide(telephone: string): boolean {
  return telephone.length <= TELEPHONE_MAX && telephone.replace(/\D/g, "").length >= CHIFFRES_TELEPHONE_MIN;
}

function validerContact(v: unknown): ContactUrgenceQg | null {
  if (!estObjet(v) || typeof v.nom !== "string" || typeof v.telephone !== "string") return null;
  const nom = v.nom.trim();
  const telephone = v.telephone.trim();
  if (nom === "" || nom.length > NOM_CONTACT_MAX || !telephoneValide(telephone)) return null;
  return { nom, telephone };
}

/** PUT /api/qg/contacts : liste complète (0 à 10 contacts) ; null si un seul contact est invalide. */
export function validerContacts(corps: unknown): ContactUrgenceQg[] | null {
  if (!estObjet(corps) || !Array.isArray(corps.contacts) || corps.contacts.length > BORNES_ENVOI.contactsMax) return null;
  const contacts = corps.contacts.map(validerContact);
  return contacts.every((c) => c !== null) ? contacts : null;
}

/** Nom déclaré par l'opérateur du QG (un libellé, pas une identité) : 1 à 40 caractères après trim. */
export function validerOperateur(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const nom = v.trim();
  return nom === "" || nom.length > BORNES_ENVOI.operateurMax ? null : nom;
}

/** Clé d'un constat du QG (voir qg-etat.ts) : préfixe de règle connu, puis 1 à 100 caractères sûrs. */
export function validerCle(v: unknown): string | null {
  return typeof v === "string" && MOTIF_CLE.test(v) ? v : null;
}
