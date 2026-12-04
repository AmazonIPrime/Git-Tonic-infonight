import type { SQLOutputValue } from "node:sqlite";
import { derniersSignesParType, listerRelances, listerSignesVie, listerTests } from "@/lib/data/qg";
import { listerConstantes, obtenirConditions, type ConditionsRecues } from "@/lib/data/sante";
import { alertesRobotsActives } from "@/lib/data/sante-robots";
import { getDb } from "@/lib/db/connexion";
import type { Position } from "@/lib/domain/cockpit";
import type { ChaleurQg, ContactUrgenceQg, EtatConsolide, PositionQg, TypeEvenement } from "@/lib/domain/qg-contrat";
import {
  consoliderEtat,
  HEURES_TRACE,
  JOURNAL_MAX,
  positionLaPlusRecente,
  SERIE_VIGILANCE_MAX,
  type BattementLu,
  type EvenementLu,
} from "@/lib/domain/qg-etat";
import { constantesValides, evaluerRisque, jourDuDepart, remarquesReleve } from "@/lib/domain/sante";

type Ligne = Record<string, SQLOutputValue>;

/* ------------------------------------------------------------------ Lectures des tables de la télé-assistance */

const texte = (v: SQLOutputValue): string | null => (v === null ? null : String(v));
const nombre = (v: SQLOutputValue): number | null => (v === null ? null : Number(v));

function position(l: Ligne, repli: string): PositionQg | null {
  if (l.lat === null || l.lon === null) return null;
  return { lat: Number(l.lat), lon: Number(l.lon), precisionM: nombre(l.precision_m), mesureeLe: texte(l.position_le) ?? repli };
}

function lireBattement(l: Ligne): BattementLu {
  const mesureLe = String(l.mesure_le);
  const enCharge = l.en_charge === null ? null : Number(l.en_charge) === 1;
  return {
    id: Number(l.id),
    mesureLe,
    position: position(l, mesureLe),
    batterie: l.batterie === null ? null : { niveau: Number(l.batterie), enCharge },
  };
}

function lireEvenement(l: Ligne): EvenementLu {
  const date = String(l.date);
  const closLe = texte(l.clos_le);
  return {
    id: Number(l.id),
    type: String(l.type) as TypeEvenement,
    date,
    position: position(l, date),
    jusqua: texte(l.jusqua),
    cible: texte(l.cible),
    clos: closLe === null ? null : { le: closLe, par: String(l.clos_par) },
  };
}

/** Battements des HEURES_TRACE dernières heures, et toujours le dernier reçu (même plus ancien). */
export function listerBattementsRecents(maintenant: Date): BattementLu[] {
  const depuis = new Date(maintenant.getTime() - HEURES_TRACE * 3_600_000).toISOString();
  const lignes = getDb()
    .prepare(
      `SELECT * FROM battements_qg WHERE mesure_le >= ?
       UNION SELECT * FROM (SELECT * FROM battements_qg ORDER BY mesure_le DESC, id DESC LIMIT 1)
       ORDER BY mesure_le, id`,
    )
    .all(depuis);
  return lignes.map(lireBattement);
}

/** 50 derniers événements, plus les SOS et chutes encore ouverts, la dernière pause et la dernière reprise. */
export function listerEvenementsPourEtat(): EvenementLu[] {
  const lignes = getDb()
    .prepare(
      `SELECT * FROM (SELECT * FROM evenements_qg ORDER BY date DESC, id DESC LIMIT ?)
       UNION SELECT * FROM evenements_qg WHERE type IN ('sos', 'chute') AND clos_le IS NULL
       UNION SELECT * FROM (SELECT * FROM evenements_qg WHERE type = 'pause' ORDER BY date DESC, id DESC LIMIT 1)
       UNION SELECT * FROM (SELECT * FROM evenements_qg WHERE type = 'reprise' ORDER BY date DESC, id DESC LIMIT 1)
       ORDER BY date DESC, id DESC`,
    )
    .all(JOURNAL_MAX);
  return lignes.map(lireEvenement);
}

export function listerAcquittements(): { cle: string; par: string; le: string }[] {
  const lignes = getDb().prepare("SELECT cle, par, le FROM acquittements_qg ORDER BY le DESC LIMIT ?").all(JOURNAL_MAX);
  return lignes.map((l) => ({ cle: String(l.cle), par: String(l.par), le: String(l.le) }));
}

export function lireContacts(): { liste: ContactUrgenceQg[]; misAJourLe: string | null } {
  const lignes = getDb().prepare("SELECT nom, telephone, mis_a_jour_le FROM contacts_urgence_qg ORDER BY rang").all();
  return {
    liste: lignes.map((l) => ({ nom: String(l.nom), telephone: String(l.telephone) })),
    misAJourLe: lignes.length === 0 ? null : String(lignes[0].mis_a_jour_le),
  };
}

/** Le SEUL dernier trajet planifié (table du trajet, lue sans la modifier) et ses points. */
export function lireDernierTrajet(): EtatConsolide["trajet"] {
  const db = getDb();
  const trajet = db.prepare("SELECT id, nom, cree_le FROM trajets ORDER BY cree_le DESC, id DESC LIMIT 1").get();
  if (!trajet) return null;
  const points = db.prepare("SELECT lat, lon FROM points_trajet WHERE trajet_id = ? ORDER BY ordre").all(trajet.id);
  return {
    id: Number(trajet.id),
    nom: String(trajet.nom),
    creeLe: String(trajet.cree_le),
    points: points.map((p) => ({ lat: Number(p.lat), lon: Number(p.lon) })),
  };
}

/* ------------------------------------------------------------------ Risque de chaleur, sans attendre le réseau */

/** La météo d'une position change lentement : elle est redemandée au plus toutes les 15 min par zone de 0,1°. */
export const VALIDITE_CHALEUR_MS = 15 * 60_000;

type CacheChaleur = { cle: string; obtenuLe: number; releve: ConditionsRecues | null };
let cache: CacheChaleur | null = null;
let enVol: Promise<void> | null = null;

function cleZone(p: Position | null): string {
  return p === null ? "cockpit" : `${p.lat.toFixed(1)},${p.lon.toFixed(1)}`;
}

/** Recalcul unique en vol : obtenirConditions (Open-Meteo, 8 s au plus, puis dernier relevé enregistré). */
function lancerRecalcul(p: Position | null, cle: string, maintenant: Date): void {
  if (enVol) return;
  enVol = obtenirConditions(p)
    .then((releve) => {
      cache = { cle, obtenuLe: maintenant.getTime(), releve };
    })
    .catch((erreur: unknown) => {
      console.error("Météo du risque de chaleur indisponible", erreur);
    })
    .finally(() => {
      enVol = null;
    });
}

/**
 * Risque de coup de chaleur à la dernière position connue (sinon celle du cockpit), calculé par les fonctions de C2.
 * Ne bloque jamais : la météo en cache sert tout de suite (même périmée ou d'une autre zone), le recalcul part
 * en arrière-plan. Les constantes, locales, sont relues à chaque fois. Null tant qu'aucune météo n'est connue.
 */
export function chaleurSansAttendre(p: Position | null, maintenant: Date): ChaleurQg | null {
  const cle = cleZone(p);
  if (cache?.cle !== cle || maintenant.getTime() - cache.obtenuLe >= VALIDITE_CHALEUR_MS) lancerRecalcul(p, cle, maintenant);
  const releve = cache?.releve ?? null;
  if (releve === null) return null;
  const constantes = constantesValides(listerConstantes(1)[0], maintenant);
  const risque = evaluerRisque(jourDuDepart(releve.conditions, maintenant), constantes, remarquesReleve(releve, maintenant));
  return {
    niveau: risque.niveau,
    titre: risque.titre,
    reporter: risque.reporter,
    recommandation: risque.recommandation,
    calculeLe: maintenant.toISOString(),
  };
}

/** Pour les tests : attendre le recalcul en vol, puis repartir d'un cache vide. */
export async function attendreRecalculChaleur(): Promise<void> {
  await enVol;
}
export function viderCacheChaleur(): void {
  cache = null;
  enVol = null;
}

/* ------------------------------------------------------------------ Assemblage */

/** État complet de l'explorateur pour le QG « Star Command » : lit la base, n'attend jamais le réseau. */
export async function lireEtatConsolide(maintenant: Date = new Date()): Promise<EtatConsolide> {
  const battements = listerBattementsRecents(maintenant);
  const evenements = listerEvenementsPourEtat();
  const position = positionLaPlusRecente(battements, evenements);
  return consoliderEtat(
    {
      tests: listerTests(SERIE_VIGILANCE_MAX),
      derniersSignes: derniersSignesParType(),
      signesRecents: listerSignesVie(JOURNAL_MAX),
      relances: listerRelances(JOURNAL_MAX),
      battements,
      evenements,
      acquittements: listerAcquittements(),
      chaleur: chaleurSansAttendre(position && { lat: position.lat, lon: position.lon }, maintenant),
      robots: alertesRobotsActives(maintenant),
      trajet: lireDernierTrajet(),
      contacts: lireContacts(),
    },
    maintenant,
  );
}
