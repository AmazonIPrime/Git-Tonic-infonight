import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { schemas } from "./schemas";

/**
 * Base SQLite unique de l'appli (module intégré à Node, aucune dépendance native).
 * Chemin : variable DB_PATH (prod : /app/data/app.db, volume Docker ; tests : ":memory:").
 * Ouverte à la demande, JAMAIS à l'import : le build Next ne doit pas toucher à la base.
 */
let base: DatabaseSync | undefined;

function cheminBase(): string {
  return process.env.DB_PATH ?? "data/app.db";
}

export function getDb(): DatabaseSync {
  if (!base) {
    const chemin = cheminBase();
    if (chemin !== ":memory:") mkdirSync(dirname(chemin), { recursive: true });
    base = new DatabaseSync(chemin);
    base.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
    for (const schema of schemas) base.exec(schema);
  }
  return base;
}

/** Pour les tests : ferme la base, la prochaine lecture repart d'une base neuve. */
export function fermerDb(): void {
  base?.close();
  base = undefined;
}
