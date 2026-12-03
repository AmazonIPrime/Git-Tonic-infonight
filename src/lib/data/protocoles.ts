import type { DatabaseSync } from "node:sqlite";
import { getDb } from "@/lib/db/connexion";
import type { Categorie, Etape, Protocole, SuiviProtocole } from "@/lib/domain/protocoles";

export type ProtocoleResume = SuiviProtocole & {
  id: number;
  nom: string;
  categorie: Categorie;
  nombreEtapes: number;
};

export type EtapeEnregistree = Etape & { id: number };
export type ProtocoleEnregistre = Omit<Protocole, "etapes"> & { id: number; etapes: EtapeEnregistree[] };

export type NouvelleExecution = {
  protocoleId: number;
  date: string;
  conforme: boolean;
  resultats: { etapeId: number; conforme: boolean; remarque: string }[];
};

export type ExecutionEnregistree = {
  id: number;
  date: string;
  conforme: boolean;
  nonConformes: { libelle: string; remarque: string }[];
};

/** Nombre d'exécutions affichées dans l'historique d'un protocole. */
export const HISTORIQUE_MAX = 50;

function enTransaction<T>(travail: (db: DatabaseSync) => T): T {
  const db = getDb();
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

export function listerProtocoles(): ProtocoleResume[] {
  const lignes = getDb()
    .prepare(
      `SELECT p.id, p.nom, p.categorie, p.periodicite_jours, p.cree_le,
        (SELECT COUNT(*) FROM protocole_etapes e WHERE e.protocole_id = p.id) AS nombre_etapes,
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
    nombreEtapes: Number(l.nombre_etapes),
    derniereExecution: l.derniere_execution as string | null,
    dernierConforme: booleen(l.dernier_conforme),
  }));
}

export function lireProtocole(id: number): ProtocoleEnregistre | null {
  const db = getDb();
  const p = db.prepare("SELECT * FROM protocoles WHERE id = ?").get(id);
  if (!p) return null;
  const etapes = db
    .prepare("SELECT id, libelle, critere FROM protocole_etapes WHERE protocole_id = ? ORDER BY rang")
    .all(id)
    .map((e) => ({ id: Number(e.id), libelle: e.libelle as string, critere: e.critere as string | null }));
  return {
    id,
    nom: p.nom as string,
    categorie: p.categorie as Categorie,
    periodiciteJours: periodicite(p.periodicite_jours),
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

export function supprimerProtocole(id: number): void {
  getDb().prepare("DELETE FROM protocoles WHERE id = ?").run(id);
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

/** Exécutions les plus récentes d'abord, avec leurs étapes non conformes dans l'ordre du protocole. */
export function listerExecutions(protocoleId: number): ExecutionEnregistree[] {
  const db = getDb();
  const executions = db
    .prepare("SELECT id, date, conforme FROM protocole_executions WHERE protocole_id = ? ORDER BY date DESC, id DESC LIMIT ?")
    .all(protocoleId, HISTORIQUE_MAX);
  const ecarts = db
    .prepare(
      `SELECT r.execution_id, e.libelle, r.remarque
      FROM protocole_resultats r JOIN protocole_etapes e ON e.id = r.etape_id
      WHERE e.protocole_id = ? AND r.conforme = 0
      ORDER BY e.rang`,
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
