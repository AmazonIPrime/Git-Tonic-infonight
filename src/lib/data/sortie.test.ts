// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fermerDb } from "@/lib/db/connexion";
import { ajouterEquipement, listerEquipements, supprimerEquipement } from "./sortie";

describe("données du paquetage", () => {
  beforeEach(() => {
    process.env.DB_PATH = ":memory:";
  });
  afterEach(() => {
    fermerDb();
    delete process.env.DB_PATH;
  });

  it("enregistre, relit et supprime un équipement", () => {
    const radio = { nom: "Radio", categorie: "communication" as const, quantite: 1, operationnel: true, batterie: 80, autonomie: 12 };
    ajouterEquipement(radio);
    ajouterEquipement({ ...radio, nom: "Gourde", categorie: "eau", operationnel: false, batterie: null, autonomie: null });
    const liste = listerEquipements();
    expect(liste).toHaveLength(2);
    expect(liste[0]).toMatchObject(radio);
    expect(liste[1]).toMatchObject({ nom: "Gourde", operationnel: false, batterie: null });
    supprimerEquipement(liste[0].id);
    expect(listerEquipements()).toHaveLength(1);
  });
});
