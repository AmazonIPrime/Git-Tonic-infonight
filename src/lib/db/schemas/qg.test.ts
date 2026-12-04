// @vitest-environment node
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";
import { schemaQg } from "./qg";

/** Les trois tables du QG telles qu'elles existent en prod avant la télé-assistance (avec des lignes). */
const SCHEMA_PROD_AVANT = `
CREATE TABLE tests_vigilance (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  temps_median_ms INTEGER NOT NULL CHECK (temps_median_ms > 0),
  faux_departs INTEGER NOT NULL CHECK (faux_departs >= 0),
  niveau TEXT NOT NULL CHECK (niveau IN ('bonne', 'moyenne', 'degradee'))
);
CREATE TABLE signes_vie (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('checkin', 'mouvement')),
  intensite REAL
);
CREATE TABLE relances_qg (id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL);
`;

const NOUVELLES_TABLES = ["acquittements_qg", "battements_qg", "contacts_urgence_qg", "evenements_qg"];

describe("migration du schéma du QG", () => {
  let base: DatabaseSync | undefined;
  afterEach(() => base?.close());

  it("se rejoue deux fois sur la base de prod sans toucher aux lignes existantes", () => {
    base = new DatabaseSync(":memory:");
    base.exec(SCHEMA_PROD_AVANT);
    base.exec(
      "INSERT INTO signes_vie (date, type, intensite) VALUES ('2026-12-03T20:00:00.000Z', 'checkin', NULL), ('2026-12-03T21:00:00.000Z', 'mouvement', 2.5);" +
        "INSERT INTO tests_vigilance (date, temps_median_ms, faux_departs, niveau) VALUES ('2026-12-03T20:30:00.000Z', 380, 0, 'bonne');" +
        "INSERT INTO relances_qg (date) VALUES ('2026-12-03T22:00:00.000Z');",
    );
    base.exec(schemaQg);
    base.exec(schemaQg);

    expect(base.prepare("SELECT type, intensite FROM signes_vie ORDER BY id").all()).toEqual([
      { type: "checkin", intensite: null },
      { type: "mouvement", intensite: 2.5 },
    ]);
    expect(base.prepare("SELECT COUNT(*) AS n FROM tests_vigilance").get()).toEqual({ n: 1 });
    expect(base.prepare("SELECT COUNT(*) AS n FROM relances_qg").get()).toEqual({ n: 1 });
    const tables = base.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name IN (?, ?, ?, ?) ORDER BY name").all(...NOUVELLES_TABLES);
    expect(tables.map((t) => t.name)).toEqual(NOUVELLES_TABLES);
    expect(() => base?.exec("INSERT INTO signes_vie (date, type) VALUES ('2026-12-04T00:00:00.000Z', 'sos')")).toThrow(/CHECK/);
  });

  it("borne les mesures du téléphone et garde un seul exemplaire par identifiant client", () => {
    base = new DatabaseSync(":memory:");
    base.exec(schemaQg);
    const inserer = base.prepare("INSERT INTO battements_qg (id_client, mesure_le, recu_le, raison, lat, batterie) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (id_client) DO NOTHING");
    expect(Number(inserer.run("abcdefgh", "t", "t", "periodique", 10, 0.5).changes)).toBe(1);
    expect(Number(inserer.run("abcdefgh", "t", "t", "periodique", 10, 0.5).changes)).toBe(0);
    expect(() => inserer.run("ijklmnop", "t", "t", "periodique", 95, 0.5)).toThrow(/CHECK/);
    expect(() => inserer.run("qrstuvwx", "t", "t", "periodique", 10, 1.5)).toThrow(/CHECK/);
  });
});
