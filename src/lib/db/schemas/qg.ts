/** Tables du chantier « qg » (voir docs/SUJET.md). Dates ISO 8601 en UTC. */
export const schemaQg = `
CREATE TABLE IF NOT EXISTS tests_vigilance (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  temps_median_ms INTEGER NOT NULL CHECK (temps_median_ms > 0),
  faux_departs INTEGER NOT NULL CHECK (faux_departs >= 0),
  niveau TEXT NOT NULL CHECK (niveau IN ('bonne', 'moyenne', 'degradee'))
);
CREATE TABLE IF NOT EXISTS signes_vie (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('checkin', 'mouvement')),
  intensite REAL
);
`;
