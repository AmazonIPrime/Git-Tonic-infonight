/**
 * Tables du trajet : lieux de repère posés par l'explorateur et trajets planifiés (voir src/lib/domain/trajet.ts).
 * trajets.etapes : points de passage en JSON [{ lat, lon, nom }] (voir src/lib/domain/etapes.ts). Les bases créées
 * avant cette colonne la reçoivent une fois, par la migration gardée de src/lib/data/trajet.ts.
 */
export const schemaTrajet = `
CREATE TABLE IF NOT EXISTS lieux (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nom TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('camp', 'helisurface', 'repere')),
  lat REAL NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lon REAL NOT NULL CHECK (lon BETWEEN -180 AND 180)
);
CREATE TABLE IF NOT EXISTS trajets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nom TEXT NOT NULL,
  cree_le TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  etapes TEXT NOT NULL DEFAULT '[]'
);
CREATE TABLE IF NOT EXISTS points_trajet (
  trajet_id INTEGER NOT NULL REFERENCES trajets(id) ON DELETE CASCADE,
  ordre INTEGER NOT NULL,
  lat REAL NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lon REAL NOT NULL CHECK (lon BETWEEN -180 AND 180),
  altitude REAL,
  PRIMARY KEY (trajet_id, ordre)
);
-- Cache des lieux OpenStreetMap par tuile fixe de 0,25° (voir src/lib/domain/lieux-osm.ts) : cle « lat:lon » des
-- indices de tuile, lu_le = date ISO de la réponse Overpass, lieux = JSON des lieux de la tuile (« [] » si aucun).
CREATE TABLE IF NOT EXISTS lieux_osm_tuiles (
  cle TEXT PRIMARY KEY,
  lu_le TEXT NOT NULL,
  lieux TEXT NOT NULL DEFAULT '[]'
);
`;
