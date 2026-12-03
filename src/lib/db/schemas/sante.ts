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
`;
