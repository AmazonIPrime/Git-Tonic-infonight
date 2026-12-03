import type { DatabaseSync } from "node:sqlite";
import { getDb } from "@/lib/db/connexion";
import { TYPES_SIGNES_VIE, definitionSignesVie } from "@/lib/db/schemas/qg";
import type { NiveauVigilance, ResultatTest, TestEnregistre } from "@/lib/domain/qg";

export type SigneEnregistre = { id: number; date: string; type: (typeof TYPES_SIGNES_VIE)[number]; intensite: number | null };
export type TestLu = TestEnregistre & { id: number };

const TABLE_PROVISOIRE = "signes_vie_elargie";

/** Vrai si le CHECK de signes_vie accepte déjà tous les types (base neuve, ou déjà reconstruite). */
function signesVieAJour(db: DatabaseSync): boolean {
  const ligne = db.prepare("SELECT sql FROM sqlite_schema WHERE type = 'table' AND name = 'signes_vie'").get();
  const sql = String(ligne?.sql ?? "");
  return TYPES_SIGNES_VIE.every((t) => sql.includes(`'${t}'`));
}

/**
 * Évolution sûre de signes_vie, créée en prod (après !17) avec un CHECK limité à « checkin » et « mouvement ».
 * SQLite ne sait pas modifier un CHECK : on reconstruit la table (nouvelle table, copie des lignes avec leurs id,
 * suppression de l'ancienne, renommage), dans une seule transaction : en cas d'erreur, rien n'a changé.
 * Idempotente : rien n'est fait quand le CHECK connaît déjà tous les types.
 */
export function elargirSignesVie(db: DatabaseSync): void {
  db.exec("BEGIN IMMEDIATE");
  try {
    if (!signesVieAJour(db)) {
      db.exec(`${definitionSignesVie(TABLE_PROVISOIRE)}
INSERT INTO ${TABLE_PROVISOIRE} (id, date, type, intensite) SELECT id, date, type, intensite FROM signes_vie;
DROP TABLE signes_vie;
ALTER TABLE ${TABLE_PROVISOIRE} RENAME TO signes_vie;`);
    }
    db.exec("COMMIT");
  } catch (erreur) {
    db.exec("ROLLBACK");
    throw erreur;
  }
}

const basesVerifiees = new WeakSet<DatabaseSync>();

/** La base, avec signes_vie mise à jour une fois par connexion, avant toute lecture ou écriture du QG. */
function base(): DatabaseSync {
  const db = getDb();
  if (!basesVerifiees.has(db)) {
    elargirSignesVie(db);
    basesVerifiees.add(db);
  }
  return db;
}

/** Nombre de lignes d'historique montrées au QG. */
export const LIMITE_HISTORIQUE = 10;

export function enregistrerTest(test: ResultatTest, date: Date): void {
  base()
    .prepare("INSERT INTO tests_vigilance (date, temps_median_ms, faux_departs, niveau) VALUES (?, ?, ?, ?)")
    .run(date.toISOString(), test.tempsMedianMs, test.fauxDeparts, test.niveau);
}

export function enregistrerSigneVie(type: SigneEnregistre["type"], intensite: number | null, date: Date): void {
  base()
    .prepare("INSERT INTO signes_vie (date, type, intensite) VALUES (?, ?, ?)")
    .run(date.toISOString(), type, intensite);
}

export function listerTests(limite = LIMITE_HISTORIQUE): TestLu[] {
  const lignes = base().prepare("SELECT * FROM tests_vigilance ORDER BY date DESC, id DESC LIMIT ?").all(limite);
  return lignes.map((l) => ({
    id: Number(l.id),
    date: l.date as string,
    tempsMedianMs: Number(l.temps_median_ms),
    fauxDeparts: Number(l.faux_departs),
    niveau: l.niveau as NiveauVigilance,
  }));
}

export function listerSignesVie(limite = LIMITE_HISTORIQUE): SigneEnregistre[] {
  const lignes = base().prepare("SELECT * FROM signes_vie ORDER BY date DESC, id DESC LIMIT ?").all(limite);
  return lignes.map((l) => ({
    id: Number(l.id),
    date: l.date as string,
    type: l.type as SigneEnregistre["type"],
    intensite: l.intensite as number | null,
  }));
}

/** Date ISO du dernier mouvement enregistré, null s'il n'y en a pas. */
export function dateDernierMouvement(): string | null {
  const ligne = base().prepare("SELECT MAX(date) AS date FROM signes_vie WHERE type = 'mouvement'").get();
  return (ligne?.date as string | null | undefined) ?? null;
}
