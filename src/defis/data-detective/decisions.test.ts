// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as paquetage from "@/lib/data/sortie";
import { fermerDb } from "@/lib/db/connexion";
import { appliquerDecision, listerDecisions } from "./decisions";

const GOURDE = { nom: "Gourde", categorie: "eau", quantite: 1.5, operationnel: true, batterie: null, autonomie: null } as const;
const SORTIE = { heures: 2, difficulte: "facile" } as const;

describe("journal des décisions", () => {
  beforeEach(() => {
    process.env.DB_PATH = ":memory:";
    paquetage.ajouterEquipement(GOURDE);
    paquetage.ajouterEquipement(GOURDE);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    fermerDb();
    delete process.env.DB_PATH;
  });

  const signature = () => paquetage.listerEquipements().map((e) => e.id).join("-");

  it("laisse l'anomalie à vérifier sans toucher au paquetage", () => {
    expect(appliquerDecision({ signature: signature(), choix: "a_verifier", motif: "à recompter" }, null)).toBe(true);
    expect(paquetage.listerEquipements()).toHaveLength(2);
    const [decision] = listerDecisions();
    expect(decision).toMatchObject({ choix: "a_verifier", motif: "à recompter" });
    expect(decision.date).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
    expect(decision.details.avant.verdict).toBeNull();
  });

  it("applique la correction et conserve les lignes retirées", () => {
    const avant = paquetage.listerEquipements();
    expect(appliquerDecision({ signature: signature(), choix: "corrigee", motif: "saisie double" }, SORTIE)).toBe(true);
    expect(paquetage.listerEquipements()).toEqual([avant[1]]);
    const [{ details }] = listerDecisions();
    expect(details.lignes).toEqual(avant);
    expect(details.conservee).toBe(avant[1].id);
    expect(details.sortie).toEqual(SORTIE);
    expect([details.avant.eauLitres, details.apres.eauLitres]).toEqual([3, 1.5]);
  });

  it("refuse une anomalie qui n'existe plus", () => {
    expect(appliquerDecision({ signature: "98-99", choix: "corrigee", motif: "périmé" }, null)).toBe(false);
    expect(listerDecisions()).toEqual([]);
    expect(paquetage.listerEquipements()).toHaveLength(2);
  });

  it("annule tout si le retrait échoue", () => {
    vi.spyOn(paquetage, "supprimerEquipement").mockImplementation(() => {
      throw new Error("disque plein");
    });
    expect(() => appliquerDecision({ signature: signature(), choix: "corrigee", motif: "double" }, null)).toThrow("disque plein");
    expect(listerDecisions()).toEqual([]);
    expect(paquetage.listerEquipements()).toHaveLength(2);
  });
});
