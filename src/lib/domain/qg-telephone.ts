/**
 * Chantier C5, côté téléphone de l'explorateur : quand envoyer un battement au QG, et la file d'envoi hors ligne.
 * Fonctions pures (aucun accès au navigateur) : le composant global de télé-assistance les appelle.
 */
import { formaterHorodatage } from "./qg";
import {
  BORNES_ENVOI,
  CADENCE_BATTEMENT,
  type BatterieEntrante,
  type BattementEntrant,
  type EvenementEntrant,
  type PositionEntrante,
  type RaisonBattement,
  type ReponseEnvoi,
  type RequeteBattement,
  type RequeteEvenement,
} from "./qg-contrat";
import { PAUSE_MAX_HEURES } from "./qg-etat";
import { distanceMetres } from "./trajet";

/** Ce que le téléphone sait au moment de décider d'un envoi. */
export type ResumeTelephone = { position: PositionEntrante | null; batterie: BatterieEntrante | null; mouvement: boolean };

/** Plafond de la file hors ligne : au-delà, les plus vieux battements partent, jamais un événement. */
export const FILE_MAX = 300;
/** Pause « Je suis au camp » : la borne du serveur (PAUSE_MAX_HEURES, 12 h), en ms. */
export const PAUSE_MAX_MS = PAUSE_MAX_HEURES * 3_600_000;
/** Durées proposées pour la pause, en heures. */
export const DUREES_PAUSE_H: readonly number[] = [1, 2, 4, 6, 8, 10, 12];
/** Appui maintenu qui déclenche le SOS : assez long pour ne pas partir dans une poche. */
export const DUREE_APPUI_SOS_MS = 2000;
/** Vérification du téléphone (battement, file) ; le battement lui-même part toutes les CADENCE_BATTEMENT.intervalleMs. */
export const VERIFICATION_TELEPHONE_MS = 30_000;

function positionNotable(avant: PositionEntrante | null, apres: PositionEntrante | null): boolean {
  if (apres === null) return false;
  if (avant === null) return true;
  return distanceMetres(avant, apres) >= CADENCE_BATTEMENT.distanceNotableM;
}

function estFaible(niveau: number): boolean {
  return niveau <= CADENCE_BATTEMENT.batterieFaible;
}

function batterieNotable(avant: BatterieEntrante | null, apres: BatterieEntrante | null): boolean {
  if (apres === null) return false;
  if (avant === null) return true;
  return (
    // Marge d'arrondi : 0,60 − 0,55 vaut 0,0499999… en virgule flottante.
    Math.abs(apres.niveau - avant.niveau) + 1e-9 >= CADENCE_BATTEMENT.ecartBatterieNotable ||
    estFaible(apres.niveau) !== estFaible(avant.niveau) ||
    apres.enCharge !== avant.enCharge
  );
}

/**
 * Raison d'envoyer un battement maintenant, ou null. `precedent` : le résumé du dernier battement MIS EN FILE (pas
 * forcément arrivé : hors ligne, on n'empile pas un battement à chaque vérification). `dernierEnvoiMs` : l'heure de
 * cette mise en file.
 */
export function raisonBattement(
  precedent: ResumeTelephone | null,
  actuel: ResumeTelephone,
  dernierEnvoiMs: number | null,
  maintenantMs: number,
): RaisonBattement | null {
  if (precedent === null || dernierEnvoiMs === null) return "demarrage";
  if (maintenantMs - dernierEnvoiMs >= CADENCE_BATTEMENT.intervalleMs) return "periodique";
  if (positionNotable(precedent.position, actuel.position)) return "position";
  if (batterieNotable(precedent.batterie, actuel.batterie)) return "batterie";
  if (!precedent.mouvement && actuel.mouvement) return "mouvement";
  return null;
}

/** Élément de la file : des DONNÉES (jamais une fonction), rejouables contre les routes /api/qg/* après un déploiement. */
export type ElementFile = { route: "battement"; donnee: BattementEntrant } | { route: "evenement"; donnee: EvenementEntrant };
export type Paquet = { route: ElementFile["route"]; ids: string[] };

/** Ajoute à la file (un id déjà présent n'est pas doublé). Au-delà de `max`, jette les plus vieux battements, jamais un événement. */
export function ajouterAFile(file: readonly ElementFile[], el: ElementFile, max = FILE_MAX): ElementFile[] {
  if (file.some((e) => e.donnee.id === el.donnee.id)) return [...file];
  const suite = [...file, el];
  let surplus = suite.length - max;
  if (surplus <= 0) return suite;
  return suite.filter((e) => {
    if (surplus > 0 && e.route === "battement") {
      surplus -= 1;
      return false;
    }
    return true;
  });
}

function octets(valeur: unknown): number {
  return new TextEncoder().encode(JSON.stringify(valeur)).length;
}

/** Corps JSON du paquet, tel qu'attendu par la route. */
export function corpsDuPaquet(file: readonly ElementFile[], paquet: Paquet): RequeteBattement | RequeteEvenement {
  const ids = new Set(paquet.ids);
  const retenus = file.filter((e) => e.route === paquet.route && ids.has(e.donnee.id));
  if (paquet.route === "evenement") {
    return { evenements: retenus.flatMap((e) => (e.route === "evenement" ? [e.donnee] : [])) };
  }
  return { battements: retenus.flatMap((e) => (e.route === "battement" ? [e.donnee] : [])) };
}

/**
 * Prochain paquet à envoyer : les événements d'abord (un SOS passe avant les battements en retard), dans l'ordre de la
 * file, au plus le nombre et la taille acceptés par le serveur (un élément seul trop gros part quand même : le serveur
 * le refusera et la file s'en débarrassera). null : file vide.
 */
export function paquetSuivant(file: readonly ElementFile[]): Paquet | null {
  if (file.length === 0) return null;
  const route: Paquet["route"] = file.some((e) => e.route === "evenement") ? "evenement" : "battement";
  const max = route === "evenement" ? BORNES_ENVOI.evenementsParRequete : BORNES_ENVOI.battementsParRequete;
  const paquet: Paquet = { route, ids: [] };
  for (const e of file) {
    if (e.route !== route) continue;
    const essai = { route, ids: [...paquet.ids, e.donnee.id] };
    if (paquet.ids.length > 0 && octets(corpsDuPaquet(file, essai)) > BORNES_ENVOI.corpsMaxOctets) break;
    paquet.ids = essai.ids;
    if (paquet.ids.length >= max) break;
  }
  return paquet;
}

/** Retire de la file ce que le serveur a traité : accepté (enregistré ou déjà connu) ou refusé (invalide, à ne pas renvoyer). */
export function retirerTraites(file: readonly ElementFile[], reponse: ReponseEnvoi): ElementFile[] {
  const traites = new Set([...reponse.acceptes, ...reponse.refuses]);
  return file.filter((e) => !traites.has(e.donnee.id));
}

/** Pause en cours : sa fin est encore à venir. */
export function pauseEnCours(pause: { jusqua: string } | null, maintenantMs: number): boolean {
  return pause !== null && Date.parse(pause.jusqua) > maintenantMs;
}

/** Fin d'une pause de `heures` (au moins une minute, au plus PAUSE_MAX_MS : la borne du serveur), en ISO. */
export function finDePause(debutMs: number, heures: number): string {
  const duree = Math.min(Math.max(60_000, Math.round(heures * 60) * 60_000), PAUSE_MAX_MS);
  return new Date(debutMs + duree).toISOString();
}

/** Ce que montre la pastille d'état, en bas de l'écran. */
export type EtatPastille = {
  active: boolean;
  pauseJusqua: string | null;
  enAttente: number;
  /** Le dernier essai d'envoi a échoué (réseau) : la file attend. */
  echec: boolean;
  dernierEnvoiMs: number | null;
  maintenantMs: number;
};

function envois(n: number): string {
  return n > 1 ? `${n} envois en attente` : "1 envoi en attente";
}

/** Texte court de la pastille : l'explorateur sait d'un coup d'œil si le QG le suit. */
export function textePastille(e: EtatPastille): string {
  if (!e.active) return "Télé-assistance inactive";
  if (e.pauseJusqua !== null && pauseEnCours({ jusqua: e.pauseJusqua }, e.maintenantMs)) {
    return `Télé-assistance en pause jusqu'à ${formaterHorodatage(e.pauseJusqua, { jour: false })}`;
  }
  if (e.enAttente > 0 && e.echec) return `Hors ligne, ${envois(e.enAttente)}`;
  if (e.dernierEnvoiMs === null) return "Connexion au QG…";
  const minutes = Math.max(0, Math.floor((e.maintenantMs - e.dernierEnvoiMs) / 60_000));
  if (minutes === 0) return "QG informé à l'instant";
  if (minutes < 60) return `QG informé il y a ${minutes} min`;
  return `QG informé le ${formaterHorodatage(new Date(e.dernierEnvoiMs))}`;
}
