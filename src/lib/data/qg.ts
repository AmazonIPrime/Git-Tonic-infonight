import { getDb } from "@/lib/db/connexion";
import {
  ECART_RELEVES_MOUVEMENT_MS,
  mouvementAEnregistrer,
  relanceSansReponseEnCours,
  validerIntensite,
  type NiveauVigilance,
  type RelanceSansReponse,
  type ResultatTest,
  type SigneDeVie,
  type TestEnregistre,
} from "@/lib/domain/qg";
import type { BattementEntrant, ContactUrgenceQg, EvenementEntrant, ReponseEnvoi } from "@/lib/domain/qg-contrat";

export type SigneEnregistre = { id: number; date: string; type: "checkin" | "mouvement"; intensite: number | null };
export type TestLu = TestEnregistre & { id: number };
export type RelanceLue = RelanceSansReponse & { id: number };

/** Nombre de lignes d'historique montrées au QG. */
export const LIMITE_HISTORIQUE = 10;

export function enregistrerTest(test: ResultatTest, date: Date): void {
  getDb()
    .prepare("INSERT INTO tests_vigilance (date, temps_median_ms, faux_departs, niveau) VALUES (?, ?, ?, ?)")
    .run(date.toISOString(), test.tempsMedianMs, test.fauxDeparts, test.niveau);
}

export function enregistrerSigneVie(type: SigneEnregistre["type"], intensite: number | null, date: Date): void {
  getDb()
    .prepare("INSERT INTO signes_vie (date, type, intensite) VALUES (?, ?, ?)")
    .run(date.toISOString(), type, intensite);
}

export function listerTests(limite = LIMITE_HISTORIQUE): TestLu[] {
  const lignes = getDb().prepare("SELECT * FROM tests_vigilance ORDER BY date DESC, id DESC LIMIT ?").all(limite);
  return lignes.map((l) => ({
    id: Number(l.id),
    date: l.date as string,
    tempsMedianMs: Number(l.temps_median_ms),
    fauxDeparts: Number(l.faux_departs),
    niveau: l.niveau as NiveauVigilance,
  }));
}

export function listerSignesVie(limite = LIMITE_HISTORIQUE): SigneEnregistre[] {
  const lignes = getDb().prepare("SELECT * FROM signes_vie ORDER BY date DESC, id DESC LIMIT ?").all(limite);
  return lignes.map((l) => ({
    id: Number(l.id),
    date: l.date as string,
    type: l.type as SigneEnregistre["type"],
    intensite: l.intensite as number | null,
  }));
}

/** Date ISO du dernier mouvement enregistré, null s'il n'y en a pas. */
export function dateDernierMouvement(): string | null {
  const ligne = getDb().prepare("SELECT MAX(date) AS date FROM signes_vie WHERE type = 'mouvement'").get();
  return (ligne?.date as string | null | undefined) ?? null;
}

/**
 * Dernier signe de chaque type (au plus un check-in et un mouvement), pour évaluer l'état : un check-in qui lève une
 * relance reste vu même quand de nombreux mouvements l'ont suivi.
 */
export function derniersSignesParType(): SigneDeVie[] {
  const lignes = getDb().prepare("SELECT type, MAX(date) AS date FROM signes_vie GROUP BY type").all();
  return lignes.map((l) => ({ type: l.type as SigneEnregistre["type"], date: l.date as string }));
}

/** Relance « Tout va bien ? » restée sans réponse, signalée par le téléphone de l'explorateur. */
export function enregistrerRelance(date: Date): void {
  getDb().prepare("INSERT INTO relances_qg (date) VALUES (?)").run(date.toISOString());
}

export function listerRelances(limite = LIMITE_HISTORIQUE): RelanceLue[] {
  const lignes = getDb().prepare("SELECT * FROM relances_qg ORDER BY date DESC, id DESC LIMIT ?").all(limite);
  return lignes.map((l) => ({ id: Number(l.id), date: l.date as string }));
}

/**
 * Relance sans réponse signalée par le téléphone : enregistrée seulement si aucune n'est déjà en cours (sans check-in
 * ni test depuis). Un renvoi n'ajoute donc pas de ligne. Vrai si une ligne a été ajoutée.
 */
export function enregistrerRelanceSiNouvelle(date: Date): boolean {
  if (relanceSansReponseEnCours(listerTests(1), derniersSignesParType(), listerRelances(1)) !== null) return false;
  enregistrerRelance(date);
  return true;
}

/* ------------------------------------------------------------------ Télé-assistance : écritures */

/** Les battements de plus de 7 jours sont purgés à chaque envoi : la trace du QG n'en montre que quelques heures. */
export const PURGE_BATTEMENTS_JOURS = 7;
/** Qui clôt un SOS ou une chute quand l'explorateur y répond lui-même. */
export const CLOS_PAR_EXPLORATEUR = "explorateur";

function enTransaction<T>(travail: () => T): T {
  const db = getDb();
  db.exec("BEGIN");
  try {
    const resultat = travail();
    db.exec("COMMIT");
    return resultat;
  } catch (erreur) {
    db.exec("ROLLBACK");
    throw erreur;
  }
}

/** Tri stable par date croissante : la file hors ligne rejoue des horodatages d'origine, parfois dans le désordre. */
function parDate<T>(elements: readonly T[], date: (e: T) => string): T[] {
  return elements.toSorted((a, b) => Date.parse(date(a)) - Date.parse(date(b)));
}

function booleen(v: boolean | null | undefined): number | null {
  if (v === null || v === undefined) return null;
  return v ? 1 : 0;
}

function insererBattement(b: BattementEntrant, recu: Date): boolean {
  const resultat = getDb()
    .prepare(
      `INSERT INTO battements_qg (id_client, mesure_le, recu_le, raison, lat, lon, precision_m, position_le, batterie, en_charge, mouvement, intensite_max)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id_client) DO NOTHING`,
    )
    .run(
      b.id,
      b.mesureLe,
      recu.toISOString(),
      b.raison,
      b.position?.lat ?? null,
      b.position?.lon ?? null,
      b.position?.precisionM ?? null,
      b.position?.mesureeLe ?? null,
      b.batterie?.niveau ?? null,
      booleen(b.batterie?.enCharge),
      booleen(b.activite?.mouvement),
      b.activite?.intensiteMax ?? null,
    );
  return Number(resultat.changes) > 0;
}

/**
 * Un battement qui a vu un vrai mouvement devient un signe de vie « mouvement », au plus un par
 * ECART_RELEVES_MOUVEMENT_MS, de part et d'autre de son horodatage d'origine (la file peut le rejouer en retard).
 * Un battement immobile n'est PAS un signe de vie : le téléphone vit, pas forcément l'explorateur.
 */
function mouvementDuBattement(b: BattementEntrant): void {
  const intensite = b.activite?.mouvement ? validerIntensite(b.activite.intensiteMax) : null;
  if (intensite === null) return;
  const mesureMs = Date.parse(b.mesureLe);
  const db = getDb();
  const avant = db.prepare("SELECT MAX(date) AS date FROM signes_vie WHERE type = 'mouvement' AND date <= ?").get(b.mesureLe);
  const dernierAvant = (avant?.date as string | null | undefined) ?? null;
  if (!mouvementAEnregistrer(intensite, dernierAvant === null ? null : Date.parse(dernierAvant), mesureMs)) return;
  const limite = new Date(mesureMs + ECART_RELEVES_MOUVEMENT_MS).toISOString();
  const apres = db.prepare("SELECT 1 AS present FROM signes_vie WHERE type = 'mouvement' AND date > ? AND date < ? LIMIT 1").get(b.mesureLe, limite);
  if (apres === undefined) enregistrerSigneVie("mouvement", intensite, new Date(mesureMs));
}

/** Battements validés : enregistrés une seule fois (un renvoi est accepté sans nouvelle ligne), puis purge des anciens. */
export function enregistrerBattements(battements: readonly BattementEntrant[], recu: Date): ReponseEnvoi {
  return enTransaction(() => {
    const acceptes: string[] = [];
    for (const b of parDate(battements, (x) => x.mesureLe)) {
      if (insererBattement(b, recu)) mouvementDuBattement(b);
      acceptes.push(b.id);
    }
    const limite = new Date(recu.getTime() - PURGE_BATTEMENTS_JOURS * 86_400_000).toISOString();
    getDb().prepare("DELETE FROM battements_qg WHERE mesure_le < ?").run(limite);
    return { acceptes, refuses: [] };
  });
}

function insererEvenement(e: EvenementEntrant, recu: Date): boolean {
  const resultat = getDb()
    .prepare(
      `INSERT INTO evenements_qg (id_client, type, date, recu_le, lat, lon, precision_m, position_le, jusqua, cible)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id_client) DO NOTHING`,
    )
    .run(
      e.id,
      e.type,
      e.date,
      recu.toISOString(),
      e.position?.lat ?? null,
      e.position?.lon ?? null,
      e.position?.precisionM ?? null,
      e.position?.mesureeLe ?? null,
      e.jusqua ?? null,
      e.cible ?? null,
    );
  return Number(resultat.changes) > 0;
}

/** Clôt, par l'explorateur, les chutes ouvertes datées strictement AVANT le check-in (jamais un SOS). */
function cloreChutesAvant(date: string): void {
  getDb()
    .prepare("UPDATE evenements_qg SET clos_le = ?, clos_par = ? WHERE type = 'chute' AND clos_le IS NULL AND date < ?")
    .run(date, CLOS_PAR_EXPLORATEUR, date);
}

/** Clôt les SOS ouverts visés (cible, ou tous) datés au plus tard à l'annulation : elle suit toujours le SOS qu'elle vise. */
function cloreSosAvant(date: string, cible: string | null): void {
  getDb()
    .prepare(
      "UPDATE evenements_qg SET clos_le = ?, clos_par = ? WHERE type = 'sos' AND clos_le IS NULL AND date <= ? AND (? IS NULL OR id_client = ?)",
    )
    .run(date, CLOS_PAR_EXPLORATEUR, date, cible, cible);
}

/** Chute arrivée après le check-in qui y répond (renvois dans le désordre) : close tout de suite par ce check-in. */
function cloreChuteDejaRepondue(e: EvenementEntrant): void {
  const reponse = getDb().prepare("SELECT MIN(date) AS date FROM signes_vie WHERE type = 'checkin' AND date > ?").get(e.date);
  const date = (reponse?.date as string | null | undefined) ?? null;
  if (date === null) return;
  getDb().prepare("UPDATE evenements_qg SET clos_le = ?, clos_par = ? WHERE id_client = ?").run(date, CLOS_PAR_EXPLORATEUR, e.id);
}

/** SOS arrivé après son annulation (renvois dans le désordre) : clos tout de suite par elle. */
function cloreSosDejaAnnule(e: EvenementEntrant): void {
  const annulation = getDb()
    .prepare("SELECT MIN(date) AS date FROM evenements_qg WHERE type = 'sos_annule' AND date >= ? AND (cible IS NULL OR cible = ?)")
    .get(e.date, e.id);
  const date = (annulation?.date as string | null | undefined) ?? null;
  if (date === null) return;
  getDb().prepare("UPDATE evenements_qg SET clos_le = ?, clos_par = ? WHERE id_client = ?").run(date, CLOS_PAR_EXPLORATEUR, e.id);
}

/** Effets d'un événement NOUVEAU (jamais d'un renvoi), toujours bornés dans le temps par sa date d'origine. */
function effetsEvenement(e: EvenementEntrant): void {
  switch (e.type) {
    case "checkin":
      enregistrerSigneVie("checkin", null, new Date(e.date));
      cloreChutesAvant(e.date);
      break;
    case "relance_sans_reponse":
      enregistrerRelanceSiNouvelle(new Date(e.date));
      break;
    case "sos_annule":
      cloreSosAvant(e.date, e.cible ?? null);
      break;
    case "chute":
      cloreChuteDejaRepondue(e);
      break;
    case "sos":
      cloreSosDejaAnnule(e);
      break;
    default:
      break;
  }
}

/** Événements validés, traités par date croissante ; un renvoi est accepté sans nouvelle ligne ni nouvel effet. */
export function enregistrerEvenements(evenements: readonly EvenementEntrant[], recu: Date): ReponseEnvoi {
  return enTransaction(() => {
    const acceptes: string[] = [];
    for (const e of parDate(evenements, (x) => x.date)) {
      if (insererEvenement(e, recu)) effetsEvenement(e);
      acceptes.push(e.id);
    }
    return { acceptes, refuses: [] };
  });
}

/** Remplace la liste des contacts d'urgence par celle du téléphone (liste complète, rang = ordre reçu). */
export function remplacerContacts(contacts: readonly ContactUrgenceQg[], le: Date): void {
  enTransaction(() => {
    const db = getDb();
    db.exec("DELETE FROM contacts_urgence_qg");
    const inserer = db.prepare("INSERT INTO contacts_urgence_qg (rang, nom, telephone, mis_a_jour_le) VALUES (?, ?, ?, ?)");
    contacts.forEach((c, rang) => inserer.run(rang, c.nom, c.telephone, le.toISOString()));
  });
}

/** Prise en charge d'une alerte par un opérateur du QG : le premier qui acquitte reste. */
export function acquitter(cle: string, par: string, le: Date): void {
  getDb().prepare("INSERT INTO acquittements_qg (cle, par, le) VALUES (?, ?, ?) ON CONFLICT (cle) DO NOTHING").run(cle, par, le.toISOString());
}

/** Clôt un SOS ou une chute encore ouverts (par le QG) ; faux si l'événement n'existe pas, est déjà clos ou d'un autre type. */
export function cloreEvenement(id: number, par: string, le: Date): boolean {
  const resultat = getDb()
    .prepare("UPDATE evenements_qg SET clos_le = ?, clos_par = ? WHERE id = ? AND type IN ('sos', 'chute') AND clos_le IS NULL")
    .run(le.toISOString(), par, id);
  return Number(resultat.changes) > 0;
}
