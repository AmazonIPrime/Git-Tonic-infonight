/** Tables du chantier « cockpit » (voir docs/SUJET.md). */
export const schemaCockpit = `
CREATE TABLE IF NOT EXISTS dernier_releve (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  lat REAL NOT NULL,
  lon REAL NOT NULL,
  recu TEXT NOT NULL,
  releve TEXT NOT NULL
);
`;
