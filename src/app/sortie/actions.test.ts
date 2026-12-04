// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listerEquipements } from "@/lib/data/sortie";
import { fermerDb } from "@/lib/db/connexion";
import { ajouter, supprimer } from "./actions";

vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`redirection ${url}`);
  }),
}));

function formulaire(champs: Record<string, string>) {
  const f = new FormData();
  for (const [cle, valeur] of Object.entries(champs)) f.set(cle, valeur);
  return f;
}

describe("actions du paquetage", () => {
  beforeEach(() => {
    process.env.DB_PATH = ":memory:";
  });
  afterEach(() => {
    fermerDb();
    delete process.env.DB_PATH;
  });

  it("ajoute puis supprime un équipement", async () => {
    await ajouter(formulaire({ nom: "Radio", categorie: "communication", quantite: "1" }));
    const [radio] = listerEquipements();
    expect(radio.nom).toBe("Radio");
    await supprimer(formulaire({ id: "abc" }));
    expect(listerEquipements()).toHaveLength(1);
    await supprimer(formulaire({ id: String(radio.id) }));
    expect(listerEquipements()).toHaveLength(0);
  });

  it("renvoie vers un message si la saisie est invalide", async () => {
    await expect(ajouter(formulaire({ nom: "" }))).rejects.toThrow("redirection /sortie?erreur=saisie");
    expect(listerEquipements()).toHaveLength(0);
  });

  it("conserve la sortie choisie et quitte le message d'erreur après un ajout réussi", async () => {
    const sortie = { heures: "4", difficulte: "moderee" };
    await expect(ajouter(formulaire({ ...sortie, nom: "" }))).rejects.toThrow(
      "redirection /sortie?heures=4&difficulte=moderee&erreur=saisie",
    );
    const radio = { nom: "Radio", categorie: "communication", quantite: "1", apresErreur: "1" };
    await expect(ajouter(formulaire({ ...sortie, ...radio }))).rejects.toThrow("redirection /sortie?heures=4&difficulte=moderee");
    await expect(ajouter(formulaire(radio))).rejects.toThrow(/redirection \/sortie$/);
    expect(listerEquipements()).toHaveLength(2);
  });
});
