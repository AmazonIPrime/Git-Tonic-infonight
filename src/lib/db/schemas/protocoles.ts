/**
 * Tables du chantier « protocoles » (voir docs/SUJET.md). Suppression d'un protocole : étapes et historique suivent.
 * cree_le : date de création, échéance d'un protocole périodique jamais exécuté (valeur par défaut : l'instant d'insertion).
 * archive : 1 si le protocole est rangé (hors liste et hors retards, historique gardé).
 * Étapes : jamais réécrites une fois utilisées. Une étape retirée qui a des résultats passe à active = 0, l'historique
 * garde son libellé d'origine. rang : ordre d'affichage, renuméroté au-delà des rangs existants à chaque modification.
 * Colonnes archive et active : ajoutées aussi aux bases déjà créées, par src/lib/data/protocoles.ts.
 */
export const schemaProtocoles = `
CREATE TABLE IF NOT EXISTS protocoles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nom TEXT NOT NULL,
  categorie TEXT NOT NULL,
  periodicite_jours INTEGER CHECK (periodicite_jours IS NULL OR periodicite_jours > 0),
  cree_le TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  archive INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS protocole_etapes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  protocole_id INTEGER NOT NULL REFERENCES protocoles(id) ON DELETE CASCADE,
  rang INTEGER NOT NULL,
  libelle TEXT NOT NULL,
  critere TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  UNIQUE (protocole_id, rang)
);
CREATE TABLE IF NOT EXISTS protocole_executions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  protocole_id INTEGER NOT NULL REFERENCES protocoles(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  conforme INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS protocole_executions_par_date ON protocole_executions (protocole_id, date);
CREATE TABLE IF NOT EXISTS protocole_resultats (
  execution_id INTEGER NOT NULL REFERENCES protocole_executions(id) ON DELETE CASCADE,
  etape_id INTEGER NOT NULL REFERENCES protocole_etapes(id) ON DELETE CASCADE,
  conforme INTEGER NOT NULL,
  remarque TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (execution_id, etape_id)
);
`;
