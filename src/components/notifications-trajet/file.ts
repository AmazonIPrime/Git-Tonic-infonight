/**
 * File des notifications d'un trajet, comme celles d'un GPS : une seule à l'écran, les autres attendent. Fonctions pures :
 * le hook (use-file-notifications.ts) les appelle, la minuterie et le geste de fermeture sont dans les composants.
 */

/** Du plus pressant au moins pressant : une urgence passe devant ce qui est déjà affiché. */
export type NiveauNotification = "urgence" | "important" | "info";

const RANG: Record<NiveauNotification, number> = { urgence: 0, important: 1, info: 2 };

/** Durée d'affichage avant disparition automatique. */
export const DUREE_NOTIFICATION_MS = 6000;
/** Au-delà, on abandonne la moins pressante et la plus ancienne : une file qui s'allonge n'a plus de sens en route. */
export const ATTENTE_MAX = 4;
/** Clés des notifications uniques déjà vues, gardées pour ne pas les répéter. */
const VUES_MAX = 200;

/** Ce que produisent les déclencheurs. */
export type EntreeNotification = {
  /** Identifie l'événement : une notification de même clé déjà affichée ou en attente est remplacée, pas doublée. */
  cle: string;
  niveau: NiveauNotification;
  titre: string;
  detail?: string;
  /** Ne se produit qu'une fois par trajet (manœuvre, étape) : une clé déjà vue est ignorée. */
  unique?: boolean;
  /** Déjà annoncée par la vibration et la zone aria-live de la navigation : pas de seconde vibration ni de seconde lecture. */
  dejaSignalee?: boolean;
};

export type NotificationTrajet = EntreeNotification & { id: number };

export type EtatFile = {
  courante: NotificationTrajet | null;
  attente: readonly NotificationTrajet[];
  vues: readonly string[];
  dernierId: number;
};

export const FILE_VIDE: EtatFile = { courante: null, attente: [], vues: [], dernierId: 0 };

export const rang = (n: Pick<EntreeNotification, "niveau">) => RANG[n.niveau];

/** Insère après toutes les notifications de rang égal ou plus pressant : l'ordre d'arrivée est gardé à rang égal. */
function inserer(attente: readonly NotificationTrajet[], n: NotificationTrajet): NotificationTrajet[] {
  const apres = attente.findIndex((a) => rang(a) > rang(n));
  const position = apres === -1 ? attente.length : apres;
  return [...attente.slice(0, position), n, ...attente.slice(position)];
}

/** Abandonne la moins pressante, la plus ancienne des notifications en attente. */
function borner(attente: NotificationTrajet[]): NotificationTrajet[] {
  if (attente.length <= ATTENTE_MAX) return attente;
  const pire = Math.max(...attente.map(rang));
  const index = attente.findIndex((a) => rang(a) === pire);
  return attente.filter((_, i) => i !== index);
}

function memoriser(vues: readonly string[], entree: EntreeNotification): readonly string[] {
  if (!entree.unique || vues.includes(entree.cle)) return vues;
  return [...vues, entree.cle].slice(-VUES_MAX);
}

/**
 * Ajoute une notification. Une clé unique déjà vue est ignorée ; une clé déjà affichée est remplacée sur place (et
 * repart pour sa durée) ; une clé déjà en attente est remplacée. Plus pressante que celle affichée, elle passe devant
 * et l'autre repasse en tête de l'attente.
 */
export function empiler(etat: EtatFile, entree: EntreeNotification): EtatFile {
  if (entree.unique && etat.vues.includes(entree.cle)) return etat;
  const dernierId = etat.dernierId + 1;
  const n: NotificationTrajet = { ...entree, id: dernierId };
  const vues = memoriser(etat.vues, entree);
  const { courante } = etat;
  if (courante?.cle === n.cle) return { ...etat, courante: n, vues, dernierId };
  const attente = etat.attente.filter((a) => a.cle !== n.cle);
  if (courante === null) return { ...etat, courante: n, attente, vues, dernierId };
  if (rang(n) < rang(courante)) return { ...etat, courante: n, attente: borner([courante, ...attente]), vues, dernierId };
  return { ...etat, attente: borner(inserer(attente, n)), vues, dernierId };
}

/**
 * Retire la notification affichée (disparue seule, ou balayée) et passe à la suivante. `id` : celle que la minuterie ou le
 * geste visait ; si une autre l'a remplacée entre-temps, rien ne change.
 */
export function retirer(etat: EtatFile, id: number): EtatFile {
  if (etat.courante?.id !== id) return etat;
  const [suivante = null, ...reste] = etat.attente;
  return { ...etat, courante: suivante, attente: reste };
}
