import { afterEach, beforeEach } from "vitest";
import { fermerDb } from "@/lib/db/connexion";

/** Réservé aux tests : une base SQLite neuve, en mémoire, pour chaque cas. */
export function baseEnMemoire(): void {
  beforeEach(() => {
    process.env.DB_PATH = ":memory:";
  });
  afterEach(() => {
    fermerDb();
    delete process.env.DB_PATH;
  });
}
