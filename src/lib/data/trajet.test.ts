// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fermerDb } from "@/lib/db/connexion";
import { ajouterLieu, enregistrerTrajet, listerLieux, listerTrajets, supprimerLieu, supprimerTrajet } from "./trajet";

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
