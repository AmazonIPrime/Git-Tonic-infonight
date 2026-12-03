// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fermerDb } from "@/lib/db/connexion";
import {
  dateDernierMouvement,
  derniersSignesParType,
  enregistrerRelance,
  enregistrerSigneVie,
  enregistrerTest,
  listerRelances,
  listerSignesVie,
  listerTests,
} from "./qg";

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
    expect(derniersSignesParType()).toEqual([]);
    expect(listerRelances()).toEqual([]);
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

  it("garde le dernier check-in visible derrière une longue suite de mouvements", () => {
    enregistrerSigneVie("checkin", null, heure(1));
    for (let h = 2; h < 20; h++) enregistrerSigneVie("mouvement", 2, heure(h));
    expect(listerSignesVie().map((s) => s.type)).not.toContain("checkin");
    expect(derniersSignesParType()).toEqual(
      expect.arrayContaining([
        { type: "checkin", date: "2026-12-03T01:00:00.000Z" },
        { type: "mouvement", date: "2026-12-03T19:00:00.000Z" },
      ]),
    );
  });

  it("enregistre les relances sans réponse à part, sans toucher aux signes de vie", () => {
    enregistrerRelance(heure(20));
    enregistrerRelance(heure(21));
    expect(listerRelances()).toEqual([
      { id: 2, date: "2026-12-03T21:00:00.000Z" },
      { id: 1, date: "2026-12-03T20:00:00.000Z" },
    ]);
    expect(listerRelances(1)).toHaveLength(1);
    expect(listerSignesVie()).toEqual([]);
  });
});
