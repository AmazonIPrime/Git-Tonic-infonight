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
-- Relances « Tout va bien ? » restées sans réponse. Table à part : ce ne sont pas des signes de vie, et
-- signes_vie (avec son CHECK) reste telle quelle. Levée par le check-in ou le test qui suit.
CREATE TABLE IF NOT EXISTS relances_qg (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL
);
-- Télé-assistance (C5, MR télé-assistance). Tables NOUVELLES seulement, créées si absentes : aucune table ci-dessus
-- n'est modifiée (elles ont des lignes en prod). Pas de CHECK sur une liste de valeurs (type, raison) : elles sont
-- validées dans src/lib/domain/qg-validation.ts, et une valeur ajoutée plus tard n'obligera pas à reconstruire la table.
-- Battements du téléphone : il vit et dit ce qu'il sait (position, batterie, activité). Ce n'est pas un signe de vie.
CREATE TABLE IF NOT EXISTS battements_qg (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  id_client TEXT NOT NULL UNIQUE,
  mesure_le TEXT NOT NULL,
  recu_le TEXT NOT NULL,
  raison TEXT NOT NULL,
  lat REAL CHECK (lat BETWEEN -90 AND 90),
  lon REAL CHECK (lon BETWEEN -180 AND 180),
  precision_m REAL CHECK (precision_m >= 0),
  position_le TEXT,
  batterie REAL CHECK (batterie BETWEEN 0 AND 1),
  en_charge INTEGER,
  mouvement INTEGER,
  intensite_max REAL
);
CREATE INDEX IF NOT EXISTS battements_qg_mesure ON battements_qg (mesure_le);
-- Gestes et alertes de l'explorateur (checkin, sos, chute, pause...). clos_le / clos_par : SOS et chutes clos.
CREATE TABLE IF NOT EXISTS evenements_qg (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  id_client TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL,
  date TEXT NOT NULL,
  recu_le TEXT NOT NULL,
  lat REAL CHECK (lat BETWEEN -90 AND 90),
  lon REAL CHECK (lon BETWEEN -180 AND 180),
  precision_m REAL CHECK (precision_m >= 0),
  position_le TEXT,
  jusqua TEXT,
  cible TEXT,
  clos_le TEXT,
  clos_par TEXT
);
CREATE INDEX IF NOT EXISTS evenements_qg_date ON evenements_qg (date);
-- Prise en charge d'une alerte par un opérateur du QG (clé du constat) : le premier qui acquitte reste.
CREATE TABLE IF NOT EXISTS acquittements_qg (
  cle TEXT PRIMARY KEY,
  par TEXT NOT NULL,
  le TEXT NOT NULL
);
-- Contacts d'urgence synchronisés depuis le téléphone (liste complète remplacée à chaque envoi).
CREATE TABLE IF NOT EXISTS contacts_urgence_qg (
  rang INTEGER PRIMARY KEY,
  nom TEXT NOT NULL,
  telephone TEXT NOT NULL,
  mis_a_jour_le TEXT NOT NULL
);
`;
