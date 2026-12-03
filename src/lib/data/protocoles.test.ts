// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fermerDb } from "@/lib/db/connexion";
import type { Protocole } from "@/lib/domain/protocoles";
import {
  ajouterProtocole,
  enregistrerExecution,
  listerExecutions,
  listerProtocoles,
  lireProtocole,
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
      { nom: "Bilan", periodiciteJours: null, creeLe: creation, nombreEtapes: 2, derniereExecution: null, dernierConforme: null },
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
});
