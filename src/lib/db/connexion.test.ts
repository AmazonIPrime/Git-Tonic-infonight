// @vitest-environment node
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { fermerDb, getDb } from "./connexion";

describe("connexion SQLite", () => {
  afterEach(() => {
    fermerDb();
    delete process.env.DB_PATH;
  });

  it("ouvre une base en mémoire et la réutilise", () => {
    process.env.DB_PATH = ":memory:";
    const db = getDb();
    expect(db.prepare("SELECT 1 AS un").get()).toEqual({ un: 1 });
    expect(getDb()).toBe(db);
  });

  it("crée le dossier du fichier de base si besoin", () => {
    const dossier = mkdtempSync(join(tmpdir(), "ndi-db-"));
    process.env.DB_PATH = join(dossier, "sous-dossier", "app.db");
    getDb();
    expect(existsSync(process.env.DB_PATH)).toBe(true);
    fermerDb();
    rmSync(dossier, { recursive: true, force: true });
  });
});
