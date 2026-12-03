// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { refresh } from "next/cache";
import { listerConstantes } from "@/lib/data/sante";
import { fermerDb } from "@/lib/db/connexion";
import { enregistrer } from "./actions";

vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`redirection ${url}`);
  }),
}));

function formulaire(champs: [string, string][]) {
  const f = new FormData();
  for (const [cle, valeur] of champs) f.append(cle, valeur);
  return f;
}

describe("action des constantes", () => {
  beforeEach(() => {
    process.env.DB_PATH = ":memory:";
  });
  afterEach(() => {
    fermerDb();
    delete process.env.DB_PATH;
  });

  it("enregistre une saisie valide avec ses symptômes", async () => {
    await enregistrer(formulaire([["frequenceCardiaque", "95"], ["eauLitres", "2"], ["symptomes", "crampes"], ["symptomes", "nausee"]]));
    expect(listerConstantes()).toMatchObject([{ frequenceCardiaque: 95, eauLitres: 2, symptomes: ["nausee", "crampes"] }]);
    expect(refresh).toHaveBeenCalled();
  });

  it("renvoie vers un message si la saisie est hors bornes", async () => {
    await expect(enregistrer(formulaire([["frequenceCardiaque", "400"], ["eauLitres", "2"]]))).rejects.toThrow("redirection /sante?erreur=saisie");
    expect(listerConstantes()).toHaveLength(0);
  });
});
