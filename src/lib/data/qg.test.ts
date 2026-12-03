// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fermerDb, getDb } from "@/lib/db/connexion";
import { dateDernierMouvement, elargirSignesVie, enregistrerSigneVie, enregistrerTest, listerSignesVie, listerTests } from "./qg";

/** signes_vie telle que créée en prod par !17 : le CHECK ne connaît pas « relance_sans_reponse ». */
function ancienneTable(check = "CHECK (type IN ('checkin', 'mouvement'))") {
  const db = getDb();
  db.exec(`DROP TABLE signes_vie;
CREATE TABLE signes_vie (id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL, type TEXT NOT NULL ${check}, intensite REAL);`);
  return db;
}

function definitionActuelle(): string {
  return String(getDb().prepare("SELECT sql FROM sqlite_schema WHERE name = 'signes_vie'").get()?.sql);
}

const heure = (h: number) => new Date(Date.UTC(2026, 11, 3, h));

describe("données du QG", () => {
  beforeEach(() => {
    process.env.DB_PATH = ":memory:";
  });
  afterEach(() => {
    fermerDb();
    delete process.env.DB_PATH;
  });

  it("part d'un historique vide", () => {
    expect(listerTests()).toEqual([]);
    expect(listerSignesVie()).toEqual([]);
    expect(dateDernierMouvement()).toBeNull();
  });

  it("enregistre les tests et les relit du plus récent au plus ancien", () => {
    enregistrerTest({ tempsMedianMs: 320, fauxDeparts: 0, niveau: "bonne" }, heure(20));
    enregistrerTest({ tempsMedianMs: 650, fauxDeparts: 1, niveau: "degradee" }, heure(21));
    expect(listerTests()).toMatchObject([
      { date: "2026-12-03T21:00:00.000Z", tempsMedianMs: 650, fauxDeparts: 1, niveau: "degradee" },
      { date: "2026-12-03T20:00:00.000Z", tempsMedianMs: 320, fauxDeparts: 0, niveau: "bonne" },
    ]);
    expect(listerTests(1)).toMatchObject([{ id: 2 }]);
  });

  it("enregistre les check-ins et les mouvements", () => {
    enregistrerSigneVie("checkin", null, heure(20));
    enregistrerSigneVie("mouvement", 2.4, heure(22));
    expect(listerSignesVie()).toMatchObject([
      { date: "2026-12-03T22:00:00.000Z", type: "mouvement", intensite: 2.4 },
      { date: "2026-12-03T20:00:00.000Z", type: "checkin", intensite: null },
    ]);
    enregistrerSigneVie("mouvement", 3, heure(21));
    enregistrerSigneVie("checkin", null, heure(23));
    expect(dateDernierMouvement()).toBe("2026-12-03T22:00:00.000Z");
  });

  it("enregistre une relance restée sans réponse", () => {
    enregistrerSigneVie("relance_sans_reponse", null, heure(23));
    expect(listerSignesVie()).toMatchObject([{ type: "relance_sans_reponse", intensite: null }]);
  });

  it("élargit une fois la table de prod sans perdre une ligne, et garde la numérotation", () => {
    const db = ancienneTable();
    db.prepare("INSERT INTO signes_vie (id, date, type, intensite) VALUES (7, ?, 'mouvement', 2.5)").run(heure(20).toISOString());
    enregistrerSigneVie("relance_sans_reponse", null, heure(21));
    expect(listerSignesVie()).toEqual([
      { id: 8, date: "2026-12-03T21:00:00.000Z", type: "relance_sans_reponse", intensite: null },
      { id: 7, date: "2026-12-03T20:00:00.000Z", type: "mouvement", intensite: 2.5 },
    ]);
    const apres = definitionActuelle();
    elargirSignesVie(db);
    expect(definitionActuelle()).toBe(apres);
    expect(listerSignesVie()).toHaveLength(2);
    expect(() => db.exec("INSERT INTO signes_vie (date, type) VALUES ('x', 'inconnu')")).toThrow();
  });

  it("annule tout si la reconstruction échoue", () => {
    const db = ancienneTable("");
    db.exec("INSERT INTO signes_vie (date, type) VALUES ('2026-12-03T20:00:00.000Z', 'inconnu')");
    expect(() => elargirSignesVie(db)).toThrow();
    expect(definitionActuelle()).not.toContain("relance_sans_reponse");
    expect(db.prepare("SELECT COUNT(*) AS n FROM signes_vie").get()?.n).toBe(1);
    expect(db.prepare("SELECT name FROM sqlite_schema WHERE name = 'signes_vie_elargie'").get()).toBeUndefined();
    expect(db.isTransaction).toBe(false);
  });
});
