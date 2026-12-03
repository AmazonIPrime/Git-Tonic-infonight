/** Tables du chantier « sante » (voir docs/SUJET.md). */
export const schemaSante = `
CREATE TABLE IF NOT EXISTS constantes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  saisie TEXT NOT NULL,
  frequence_cardiaque INTEGER NOT NULL CHECK (frequence_cardiaque BETWEEN 30 AND 220),
  eau_litres REAL NOT NULL CHECK (eau_litres BETWEEN 0 AND 20),
  symptomes TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS conditions_sante (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  lat REAL NOT NULL,
  lon REAL NOT NULL,
  recu TEXT NOT NULL,
  conditions TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS signalements_robots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  robot TEXT NOT NULL CHECK (robot IN ('CH2019', 'QrX16')),
  signale TEXT NOT NULL,
  type TEXT CHECK (type IN ('serpent', 'intrusion_animal', 'autre')),
  zone TEXT,
  gravite TEXT CHECK (gravite IN ('faible', 'moyenne', 'haute')),
  etat TEXT CHECK (etat IN ('operationnel', 'batterie_faible', 'panne', 'retour_camp')),
  batterie INTEGER CHECK (batterie BETWEEN 0 AND 100),
  remarque TEXT NOT NULL DEFAULT '',
  cloture TEXT,
  motif TEXT CHECK (motif IN ('traite', 'remplace')),
  CHECK (
    (robot = 'CH2019' AND type IS NOT NULL AND zone IS NOT NULL AND gravite IS NOT NULL AND etat IS NULL AND batterie IS NULL)
    OR (robot = 'QrX16' AND etat IS NOT NULL AND type IS NULL AND zone IS NULL AND gravite IS NULL)
  ),
  CHECK ((cloture IS NULL) = (motif IS NULL))
);
CREATE INDEX IF NOT EXISTS signalements_robots_ouverts ON signalements_robots (cloture);
`;
