import type { DatabaseSync } from "node:sqlite";
import { getDb } from "@/lib/db/connexion";
import {
  planifierEtapes,
  type Categorie,
  type Etape,
  type EtapeExistante,
  type PlanEtapes,
  type Protocole,
  type ResultatExecution,
  type SuiviProtocole,
} from "@/lib/domain/protocoles";

export type ProtocoleResume = SuiviProtocole & {
  id: number;
  nom: string;
  categorie: Categorie;
  archive: boolean;
  /** Étapes en service, sans les étapes archivées. */
  nombreEtapes: number;
};

export type EtapeEnregistree = Etape & { id: number };
/** etapes : seulement les étapes en service, dans l'ordre. */
export type ProtocoleEnregistre = Omit<Protocole, "etapes"> & { id: number; archive: boolean; etapes: EtapeEnregistree[] };

export type NouvelleExecution = {
  protocoleId: number;
  date: string;
  conforme: boolean;
  resultats: ResultatExecution[];
};

export type ExecutionEnregistree = {
  id: number;
  date: string;
  conforme: boolean;
  nonConformes: { libelle: string; remarque: string }[];
};

/** Nombre d'exécutions affichées dans l'historique d'un protocole. */
export const HISTORIQUE_MAX = 50;

/** Colonnes ajoutées après la première version des tables : ajoutées une fois aux bases qui ne les ont pas. */
const COLONNES_AJOUTEES = [
  { table: "protocoles", colonne: "archive", ajout: "ALTER TABLE protocoles ADD COLUMN archive INTEGER NOT NULL DEFAULT 0" },
  { table: "protocole_etapes", colonne: "active", ajout: "ALTER TABLE protocole_etapes ADD COLUMN active INTEGER NOT NULL DEFAULT 1" },
] as const;

const basesAJour = new WeakSet<DatabaseSync>();

/** La base, avec les colonnes du chantier à jour : idempotent, vérifié une fois par ouverture. */
function base(): DatabaseSync {
  const db = getDb();
  if (!basesAJour.has(db)) {
    const existe = db.prepare("SELECT 1 FROM pragma_table_info(?) WHERE name = ?");
    for (const c of COLONNES_AJOUTEES) if (!existe.get(c.table, c.colonne)) db.exec(c.ajout);
    basesAJour.add(db);
  }
  return db;
}

function enTransaction<T>(travail: (db: DatabaseSync) => T): T {
  const db = base();
  db.exec("BEGIN");
  try {
    const resultat = travail(db);
    db.exec("COMMIT");
    return resultat;
  } catch (erreur) {
    db.exec("ROLLBACK");
    throw erreur;
  }
}

function booleen(v: unknown): boolean | null {
  return v === null ? null : v === 1;
}

function periodicite(v: unknown): number | null {
  return v === null ? null : Number(v);
}

/** Tous les protocoles, archivés compris (marqués), par nom. */
export function listerProtocoles(): ProtocoleResume[] {
  const lignes = base()
    .prepare(
      `SELECT p.id, p.nom, p.categorie, p.periodicite_jours, p.cree_le, p.archive,
        (SELECT COUNT(*) FROM protocole_etapes e WHERE e.protocole_id = p.id AND e.active = 1) AS nombre_etapes,
        x.date AS derniere_execution, x.conforme AS dernier_conforme
      FROM protocoles p
      LEFT JOIN protocole_executions x ON x.id = (
        SELECT id FROM protocole_executions WHERE protocole_id = p.id ORDER BY date DESC, id DESC LIMIT 1
      )
      ORDER BY p.nom, p.id`,
    )
    .all();
  return lignes.map((l) => ({
    id: Number(l.id),
    nom: l.nom as string,
    categorie: l.categorie as Categorie,
    periodiciteJours: periodicite(l.periodicite_jours),
    creeLe: l.cree_le as string,
    archive: l.archive === 1,
    nombreEtapes: Number(l.nombre_etapes),
    derniereExecution: l.derniere_execution as string | null,
    dernierConforme: booleen(l.dernier_conforme),
  }));
}

export function lireProtocole(id: number): ProtocoleEnregistre | null {
  const db = base();
  const p = db.prepare("SELECT * FROM protocoles WHERE id = ?").get(id);
  if (!p) return null;
  const etapes = db
    .prepare("SELECT id, libelle, critere FROM protocole_etapes WHERE protocole_id = ? AND active = 1 ORDER BY rang")
    .all(id)
    .map((e) => ({ id: Number(e.id), libelle: e.libelle as string, critere: e.critere as string | null }));
  return {
    id,
    nom: p.nom as string,
    categorie: p.categorie as Categorie,
    periodiciteJours: periodicite(p.periodicite_jours),
    archive: p.archive === 1,
    etapes,
  };
}

/** creeLe : horodatage ISO de la création, point de départ de la première échéance. */
export function ajouterProtocole(p: Protocole, creeLe: string): number {
  return enTransaction((db) => {
    const { lastInsertRowid } = db
      .prepare("INSERT INTO protocoles (nom, categorie, periodicite_jours, cree_le) VALUES (?, ?, ?, ?)")
      .run(p.nom, p.categorie, p.periodiciteJours, creeLe);
    const id = Number(lastInsertRowid);
    const etape = db.prepare("INSERT INTO protocole_etapes (protocole_id, rang, libelle, critere) VALUES (?, ?, ?, ?)");
    p.etapes.forEach((e, rang) => etape.run(id, rang, e.libelle, e.critere));
    return id;
  });
}

/**
 * Remplace nom, catégorie, périodicité et étapes sans casser l'historique (voir planifierEtapes).
 * Les rangs repartent après le plus grand rang du protocole : aucun conflit avec ceux des étapes archivées.
 * false si le protocole n'existe pas ou s'il est archivé (à réactiver d'abord).
 */
function etapesExistantes(db: DatabaseSync, protocoleId: number): EtapeExistante[] {
  return db
    .prepare(
      `SELECT e.id, e.libelle, e.critere, EXISTS (SELECT 1 FROM protocole_resultats r WHERE r.etape_id = e.id) AS utilisee
      FROM protocole_etapes e WHERE e.protocole_id = ? AND e.active = 1 ORDER BY e.rang`,
    )
    .all(protocoleId)
    .map((e) => ({ id: Number(e.id), libelle: e.libelle as string, critere: e.critere as string | null, utilisee: e.utilisee === 1 }));
}

function appliquerPlan(db: DatabaseSync, protocoleId: number, plan: PlanEtapes): void {
  /** Un agrégat renvoie toujours une ligne. */
  const { depart } = db
    .prepare("SELECT COALESCE(MAX(rang) + 1, 0) AS depart FROM protocole_etapes WHERE protocole_id = ?")
    .get(protocoleId) as { depart: number };
  const ranger = db.prepare("UPDATE protocole_etapes SET rang = ? WHERE id = ?");
  const creer = db.prepare("INSERT INTO protocole_etapes (protocole_id, rang, libelle, critere) VALUES (?, ?, ?, ?)");
  for (const [i, e] of plan.etapes.entries()) {
    if (e.id === null) creer.run(protocoleId, depart + i, e.libelle, e.critere);
    else ranger.run(depart + i, e.id);
  }
  const archiver = db.prepare("UPDATE protocole_etapes SET active = 0 WHERE id = ?");
  for (const etape of plan.archivees) archiver.run(etape);
  const supprimer = db.prepare("DELETE FROM protocole_etapes WHERE id = ?");
  for (const etape of plan.supprimees) supprimer.run(etape);
}

export function modifierProtocole(id: number, p: Protocole): boolean {
  return enTransaction((db) => {
    const { changes } = db
      .prepare("UPDATE protocoles SET nom = ?, categorie = ?, periodicite_jours = ? WHERE id = ? AND archive = 0")
      .run(p.nom, p.categorie, p.periodiciteJours, id);
    if (changes === 0) return false;
    appliquerPlan(db, id, planifierEtapes(etapesExistantes(db, id), p.etapes));
    return true;
  });
}

/** Range (archive = true) ou remet en service un protocole ; son historique est gardé. */
export function archiverProtocole(id: number, archive: boolean): void {
  base().prepare("UPDATE protocoles SET archive = ? WHERE id = ?").run(archive ? 1 : 0, id);
}

export function supprimerProtocole(id: number): void {
  base().prepare("DELETE FROM protocoles WHERE id = ?").run(id);
}

export function enregistrerExecution(x: NouvelleExecution): void {
  enTransaction((db) => {
    const { lastInsertRowid } = db
      .prepare("INSERT INTO protocole_executions (protocole_id, date, conforme) VALUES (?, ?, ?)")
      .run(x.protocoleId, x.date, x.conforme ? 1 : 0);
    const resultat = db.prepare(
      "INSERT INTO protocole_resultats (execution_id, etape_id, conforme, remarque) VALUES (?, ?, ?, ?)",
    );
    for (const r of x.resultats) resultat.run(lastInsertRowid, r.etapeId, r.conforme ? 1 : 0, r.remarque);
  });
}

/**
 * Exécutions les plus récentes d'abord, avec leurs étapes non conformes dans l'ordre du protocole au moment de
 * l'exécution (ordre d'enregistrement). Les étapes archivées depuis restent affichées avec leur libellé d'origine.
 */
export function listerExecutions(protocoleId: number): ExecutionEnregistree[] {
  const db = base();
  const executions = db
    .prepare("SELECT id, date, conforme FROM protocole_executions WHERE protocole_id = ? ORDER BY date DESC, id DESC LIMIT ?")
    .all(protocoleId, HISTORIQUE_MAX);
  const ecarts = db
    .prepare(
      `SELECT r.execution_id, e.libelle, r.remarque
      FROM protocole_resultats r JOIN protocole_etapes e ON e.id = r.etape_id
      WHERE e.protocole_id = ? AND r.conforme = 0
      ORDER BY r.rowid`,
    )
    .all(protocoleId);
  return executions.map((x) => ({
    id: Number(x.id),
    date: x.date as string,
    conforme: x.conforme === 1,
    nonConformes: ecarts
      .filter((c) => c.execution_id === x.id)
      .map((c) => ({ libelle: c.libelle as string, remarque: c.remarque as string })),
  }));
}
