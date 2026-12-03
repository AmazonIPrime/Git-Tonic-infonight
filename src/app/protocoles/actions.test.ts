// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listerProtocoles } from "@/lib/data/protocoles";
import { fermerDb } from "@/lib/db/connexion";
import { creer } from "./actions";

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

describe("actions des protocoles", () => {
  beforeEach(() => {
    process.env.DB_PATH = ":memory:";
  });
  afterEach(() => {
    fermerDb();
    delete process.env.DB_PATH;
  });

  it("crée un protocole saisi", async () => {
    await creer(formulaire({ nom: "Bilan", categorie: "santé", periodicite: "1", etapes: "Pouls\nTension | < 14" }));
    expect(listerProtocoles()).toMatchObject([{ nom: "Bilan", periodiciteJours: 1, nombreEtapes: 2 }]);
  });

  it("renvoie vers un message si la saisie est invalide", async () => {
    await expect(creer(formulaire({ nom: "Bilan", categorie: "santé", etapes: "" }))).rejects.toThrow(
      "redirection /protocoles?erreur=saisie",
    );
    expect(listerProtocoles()).toEqual([]);
  });
});
