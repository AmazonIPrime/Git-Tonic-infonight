/** Types acceptés dans signes_vie. « relance_sans_reponse » : relance « Tout va bien ? » restée sans réponse. */
export const TYPES_SIGNES_VIE = ["checkin", "mouvement", "relance_sans_reponse"] as const;

/**
 * Table des signes de vie, sous le nom donné. Le CHECK liste TYPES_SIGNES_VIE : une base créée avant
 * « relance_sans_reponse » est reconstruite une fois par elargirSignesVie (src/lib/data/qg.ts), SQLite ne sachant
 * pas modifier un CHECK.
 */
export function definitionSignesVie(nom: string): string {
  const types = TYPES_SIGNES_VIE.map((t) => `'${t}'`).join(", ");
  return `CREATE TABLE IF NOT EXISTS ${nom} (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN (${types})),
  intensite REAL
);`;
}

/** Tables du chantier « qg » (voir docs/SUJET.md). Dates ISO 8601 en UTC. */
export const schemaQg = `
CREATE TABLE IF NOT EXISTS tests_vigilance (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  temps_median_ms INTEGER NOT NULL CHECK (temps_median_ms > 0),
  faux_departs INTEGER NOT NULL CHECK (faux_departs >= 0),
  niveau TEXT NOT NULL CHECK (niveau IN ('bonne', 'moyenne', 'degradee'))
);
${definitionSignesVie("signes_vie")}
`;
