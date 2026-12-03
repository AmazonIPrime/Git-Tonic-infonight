// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fermerDb, getDb } from "@/lib/db/connexion";
import type { Protocole } from "@/lib/domain/protocoles";
import {
  ajouterProtocole,
  archiverProtocole,
  enregistrerExecution,
  listerExecutions,
  listerProtocoles,
  lireProtocole,
  modifierProtocole,
  supprimerProtocole,
} from "./protocoles";

const panneaux: Protocole = {
  nom: "Panneaux solaires",
  categorie: "énergie",
  periodiciteJours: 7,
  etapes: [
    { libelle: "Nettoyer", critere: null },
    { libelle: "Mesurer la tension", critere: "tension ≥ 12 V" },
  ],
};

const creation = "2026-11-30T10:00:00.000Z";

describe("données des protocoles", () => {
  beforeEach(() => vi.stubEnv("DB_PATH", ":memory:"));
  afterEach(() => {
    fermerDb();
    vi.unstubAllEnvs();
  });

  it("démarre sans aucun protocole", () => {
    expect(listerProtocoles()).toEqual([]);
    expect(lireProtocole(1)).toBeNull();
  });

  it("enregistre un protocole et ses étapes dans l'ordre", () => {
    const id = ajouterProtocole(panneaux, creation);
    ajouterProtocole({ ...panneaux, nom: "Bilan", categorie: "santé", periodiciteJours: null }, creation);
    expect(lireProtocole(id)).toMatchObject({ ...panneaux, id, etapes: [{ libelle: "Nettoyer" }, { critere: "tension ≥ 12 V" }] });
    expect(listerProtocoles()).toMatchObject([
      { nom: "Bilan", periodiciteJours: null, creeLe: creation, archive: false, nombreEtapes: 2, derniereExecution: null, dernierConforme: null },
      { id, nom: "Panneaux solaires", periodiciteJours: 7 },
    ]);
  });

  it("garde l'historique des exécutions, la plus récente d'abord", () => {
    const id = ajouterProtocole(panneaux, creation);
    const [nettoyer, tension] = lireProtocole(id)?.etapes ?? [];
    enregistrerExecution({
      protocoleId: id,
      date: "2026-12-01T08:00:00.000Z",
      conforme: false,
      resultats: [
        { etapeId: nettoyer.id, conforme: true, remarque: "" },
        { etapeId: tension.id, conforme: false, remarque: "11,2 V" },
      ],
    });
    enregistrerExecution({ protocoleId: id, date: "2026-12-03T08:00:00.000Z", conforme: true, resultats: [] });
    expect(listerExecutions(id)).toMatchObject([
      { date: "2026-12-03T08:00:00.000Z", conforme: true, nonConformes: [] },
      { date: "2026-12-01T08:00:00.000Z", conforme: false, nonConformes: [{ libelle: "Mesurer la tension", remarque: "11,2 V" }] },
    ]);
    expect(listerProtocoles()[0]).toMatchObject({ derniereExecution: "2026-12-03T08:00:00.000Z", dernierConforme: true });
  });

  it("annule une exécution incohérente et supprime un protocole avec son historique", () => {
    const id = ajouterProtocole(panneaux, creation);
    const incoherente = { protocoleId: id, date: "2026-12-03T08:00:00.000Z", conforme: true };
    expect(() => enregistrerExecution({ ...incoherente, resultats: [{ etapeId: 999, conforme: true, remarque: "" }] })).toThrow();
    expect(listerExecutions(id)).toEqual([]);
    enregistrerExecution({ ...incoherente, resultats: [] });
    supprimerProtocole(id);
    expect(listerProtocoles()).toEqual([]);
    expect(listerExecutions(id)).toEqual([]);
  });

  it("modifie un protocole en gardant l'historique des étapes retirées ou retouchées", () => {
    const id = ajouterProtocole(panneaux, creation);
    const [nettoyer, tension] = lireProtocole(id)?.etapes ?? [];
    const resultats = [
      { etapeId: nettoyer.id, conforme: false, remarque: "sable" },
      { etapeId: tension.id, conforme: false, remarque: "11,2 V" },
    ];
    enregistrerExecution({ protocoleId: id, date: "2026-12-01T08:00:00.000Z", conforme: false, resultats });
    const etapes = [
      { libelle: "Orienter", critere: null },
      { libelle: "Nettoyer", critere: null },
      { libelle: "Relever la tension", critere: "tension ≥ 12,5 V" },
    ];
    expect(modifierProtocole(id, { nom: "Panneaux", categorie: "camp", periodiciteJours: null, etapes })).toBe(true);
    const modifie = lireProtocole(id);
    expect(modifie).toMatchObject({ nom: "Panneaux", categorie: "camp", periodiciteJours: null, archive: false, etapes });
    expect(modifie?.etapes[1].id).toBe(nettoyer.id);
    expect(listerProtocoles()[0].nombreEtapes).toBe(3);
    expect(listerExecutions(id)[0].nonConformes).toEqual([
      { libelle: "Nettoyer", remarque: "sable" },
      { libelle: "Mesurer la tension", remarque: "11,2 V" },
    ]);
  });

  it("supprime une étape retirée sans historique et réutilise les rangs sans conflit", () => {
    const id = ajouterProtocole(panneaux, creation);
    const seule = [{ libelle: "Mesurer la tension", critere: "tension ≥ 12 V" }];
    expect(modifierProtocole(id, { ...panneaux, etapes: seule })).toBe(true);
    expect(modifierProtocole(id, panneaux)).toBe(true);
    expect(lireProtocole(id)?.etapes).toMatchObject(panneaux.etapes);
    expect(getDb().prepare("SELECT COUNT(*) AS n FROM protocole_etapes").get()).toEqual({ n: 2 });
    expect(modifierProtocole(999, panneaux)).toBe(false);
  });

  it("archive puis réactive un protocole sans perdre son historique", () => {
    const id = ajouterProtocole(panneaux, creation);
    enregistrerExecution({ protocoleId: id, date: "2026-12-03T08:00:00.000Z", conforme: true, resultats: [] });
    archiverProtocole(id, true);
    expect(listerProtocoles()[0]).toMatchObject({ archive: true, derniereExecution: "2026-12-03T08:00:00.000Z" });
    expect(lireProtocole(id)?.archive).toBe(true);
    expect(listerExecutions(id)).toHaveLength(1);
    expect(modifierProtocole(id, { ...panneaux, nom: "Autre" })).toBe(false);
    expect(lireProtocole(id)?.nom).toBe("Panneaux solaires");
    archiverProtocole(id, false);
    expect(lireProtocole(id)?.archive).toBe(false);
  });

  it("ajoute les colonnes d'archivage à une base créée avant elles", () => {
    const db = getDb();
    db.exec(`DROP TABLE protocole_resultats; DROP TABLE protocole_executions; DROP TABLE protocole_etapes; DROP TABLE protocoles;
      CREATE TABLE protocoles (id INTEGER PRIMARY KEY AUTOINCREMENT, nom TEXT NOT NULL, categorie TEXT NOT NULL,
        periodicite_jours INTEGER, cree_le TEXT NOT NULL);
      CREATE TABLE protocole_etapes (id INTEGER PRIMARY KEY AUTOINCREMENT, protocole_id INTEGER NOT NULL, rang INTEGER NOT NULL,
        libelle TEXT NOT NULL, critere TEXT, UNIQUE (protocole_id, rang));
      CREATE TABLE protocole_executions (id INTEGER PRIMARY KEY AUTOINCREMENT, protocole_id INTEGER NOT NULL, date TEXT NOT NULL,
        conforme INTEGER NOT NULL);
      CREATE TABLE protocole_resultats (execution_id INTEGER NOT NULL, etape_id INTEGER NOT NULL, conforme INTEGER NOT NULL,
        remarque TEXT NOT NULL DEFAULT '', PRIMARY KEY (execution_id, etape_id));
      INSERT INTO protocoles (nom, categorie, cree_le) VALUES ('Ancien', 'camp', '${creation}');
      INSERT INTO protocole_etapes (protocole_id, rang, libelle) VALUES (1, 0, 'Tour');`);
    expect(listerProtocoles()).toMatchObject([{ nom: "Ancien", archive: false, nombreEtapes: 1 }]);
    archiverProtocole(1, true);
    expect(lireProtocole(1)).toMatchObject({ archive: true, etapes: [{ libelle: "Tour" }] });
  });
});
