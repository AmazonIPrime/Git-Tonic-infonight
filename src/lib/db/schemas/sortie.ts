/** Tables du chantier « sortie » (voir docs/SUJET.md). */
export const schemaSortie = `
CREATE TABLE IF NOT EXISTS equipements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nom TEXT NOT NULL,
  categorie TEXT NOT NULL,
  quantite REAL NOT NULL CHECK (quantite > 0),
  operationnel INTEGER NOT NULL,
  batterie REAL,
  autonomie REAL
);
`;
