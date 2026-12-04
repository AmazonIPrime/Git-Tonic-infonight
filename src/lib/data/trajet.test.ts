// @vitest-environment node
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fermerDb, getDb } from "@/lib/db/connexion";
import { creerEtape, type Etape } from "@/lib/domain/etapes";
import { ajouterLieu, enregistrerTrajet, listerLieux, listerTrajets, supprimerLieu, supprimerTrajet } from "./trajet";

function etape(lat: number, lon: number, nom: string): Etape {
  const r = creerEtape({ lat, lon, nom });
  if (!r.ok) throw new Error("étape de test invalide");
  return r.etape;
}

describe("données du trajet", () => {
  beforeEach(() => {
    process.env.DB_PATH = ":memory:";
  });
  afterEach(() => {
    fermerDb();
    delete process.env.DB_PATH;
  });

  it("enregistre, relit et supprime un lieu", () => {
    const id = ajouterLieu({ nom: "Camp de base", type: "camp", lat: -24.7, lon: 15.3 });
    expect(listerLieux()).toEqual([{ id, nom: "Camp de base", type: "camp", lat: -24.7, lon: 15.3 }]);
    supprimerLieu(id);
    expect(listerLieux()).toEqual([]);
  });

  it("enregistre un trajet avec ses points dans l'ordre, altitude inconnue comprise", () => {
    const points = [
      { lat: -24.7, lon: 15.3, altitude: 820 },
      { lat: -24.71, lon: 15.31, altitude: null },
    ];
    const id = enregistrerTrajet("Dune 45", points);
    const [trajet] = listerTrajets();
    expect(trajet).toMatchObject({ id, nom: "Dune 45", points });
    expect(trajet.creeLe).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("enregistre les étapes dans l'ordre et les relit avec le même identifiant", () => {
    const etapes = [etape(-24.705, 15.305, "Puits, du col"), etape(-24.702, 15.301, "Abri")];
    enregistrerTrajet("Par le puits", [{ lat: -24.7, lon: 15.3, altitude: null }, { lat: -24.71, lon: 15.31, altitude: null }], etapes);
    expect(listerTrajets()[0].etapes).toEqual(etapes);
  });

  it("donne une liste d'étapes vide à un trajet enregistré sans étapes, et écarte des étapes illisibles en base", () => {
    enregistrerTrajet("Sans", [{ lat: 0, lon: 0, altitude: null }]);
    getDb().exec(`INSERT INTO trajets (nom, etapes) VALUES ('Abîmé', '[{"lat":95,"lon":0,"nom":"x"},{"lat":1,"lon":1,"nom":"Bon"}]')`);
    getDb().exec(`INSERT INTO trajets (nom, etapes) VALUES ('Illisible', 'pas du json')`);
    const parNom = Object.fromEntries(listerTrajets().map((t) => [t.nom, t.etapes.map((e) => e.nom)]));
    expect(parNom).toEqual({ Sans: [], Abîmé: ["Bon"], Illisible: [] });
  });

  it("supprime les points avec le trajet", () => {
    const id = enregistrerTrajet("A", [{ lat: 0, lon: 0, altitude: null }]);
    supprimerTrajet(id);
    expect(listerTrajets()).toEqual([]);
  });

  it("annule tout si un point est invalide", () => {
    expect(() => enregistrerTrajet("Mauvais", [{ lat: 0, lon: 0, altitude: null }, { lat: 95, lon: 0, altitude: null }])).toThrow();
    expect(listerTrajets()).toEqual([]);
  });
});

describe("migration de la colonne des étapes", () => {
  let dossier: string;

  beforeEach(() => {
    dossier = mkdtempSync(join(tmpdir(), "trajets-"));
    process.env.DB_PATH = join(dossier, "app.db");
  });
  afterEach(() => {
    fermerDb();
    delete process.env.DB_PATH;
    rmSync(dossier, { recursive: true, force: true });
  });

  /** Base de prod d'avant les étapes : la table trajets sans la colonne, avec des trajets déjà enregistrés. */
  function ancienneBase(chemin: string) {
    const db = new DatabaseSync(chemin);
    db.exec(`
      CREATE TABLE trajets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nom TEXT NOT NULL,
        cree_le TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      );
      CREATE TABLE points_trajet (
        trajet_id INTEGER NOT NULL REFERENCES trajets(id) ON DELETE CASCADE,
        ordre INTEGER NOT NULL,
        lat REAL NOT NULL CHECK (lat BETWEEN -90 AND 90),
        lon REAL NOT NULL CHECK (lon BETWEEN -180 AND 180),
        altitude REAL,
        PRIMARY KEY (trajet_id, ordre)
      );
      INSERT INTO trajets (id, nom, cree_le) VALUES (1, 'Dune 45', '2026-12-01T08:00:00.000Z');
      INSERT INTO points_trajet VALUES (1, 0, -24.7, 15.3, 820), (1, 1, -24.71, 15.31, NULL);
    `);
    db.close();
  }

  const colonnes = () => getDb().prepare("SELECT name FROM pragma_table_info('trajets')").all().map((c) => c.name);

  it("ajoute la colonne une seule fois à une base existante, sans perdre ses trajets", () => {
    ancienneBase(process.env.DB_PATH as string);
    expect(listerTrajets()).toEqual([
      {
        id: 1,
        nom: "Dune 45",
        creeLe: "2026-12-01T08:00:00.000Z",
        points: [
          { lat: -24.7, lon: 15.3, altitude: 820 },
          { lat: -24.71, lon: 15.31, altitude: null },
        ],
        etapes: [],
      },
    ]);
    expect(colonnes().filter((c) => c === "etapes")).toHaveLength(1);
    const puits = etape(-24.705, 15.305, "Puits");
    enregistrerTrajet("Nouveau", [{ lat: 0, lon: 0, altitude: null }], [puits]);

    // Redémarrage : le schéma est rejoué, la migration ne doit ni planter ni dupliquer la colonne.
    fermerDb();
    expect(listerTrajets().map((t) => [t.nom, t.etapes])).toEqual([
      ["Nouveau", [puits]],
      ["Dune 45", []],
    ]);
    expect(colonnes().filter((c) => c === "etapes")).toHaveLength(1);
  });

  it("migre aussi quand on écrit avant d'avoir lu", () => {
    ancienneBase(process.env.DB_PATH as string);
    const id = enregistrerTrajet("Premier", [{ lat: 0, lon: 0, altitude: null }], [etape(1, 1, "Abri")]);
    expect(listerTrajets().find((t) => t.id === id)?.etapes.map((e) => e.nom)).toEqual(["Abri"]);
  });
});
