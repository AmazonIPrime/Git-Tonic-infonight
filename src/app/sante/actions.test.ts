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

  it("enregistre une saisie valide et revient sur la page sans message d'erreur", async () => {
    const champs: [string, string][] = [["frequenceCardiaque", "95"], ["eauLitres", "2"], ["symptomes", "crampes"], ["symptomes", "nausee"]];
    await expect(enregistrer(formulaire(champs))).rejects.toThrow(/^redirection \/sante$/);
    expect(listerConstantes()).toMatchObject([{ frequenceCardiaque: 95, eauLitres: 2, symptomes: ["nausee", "crampes"] }]);
    expect(refresh).toHaveBeenCalled();
  });

  it("garde la position après l'enregistrement", async () => {
    const champs: [string, string][] = [["frequenceCardiaque", "70"], ["eauLitres", "3"], ["lat", "-24.7"], ["lon", "15.4"]];
    await expect(enregistrer(formulaire(champs))).rejects.toThrow(/^redirection \/sante\?lat=-24\.7&lon=15\.4$/);
  });

  it("renvoie vers un message si la saisie est hors bornes, sans perdre la position", async () => {
    const champs: [string, string][] = [["frequenceCardiaque", "400"], ["eauLitres", "2"], ["lat", "-24.7"], ["lon", "15.4"]];
    await expect(enregistrer(formulaire(champs))).rejects.toThrow("redirection /sante?lat=-24.7&lon=15.4&erreur=saisie");
    expect(listerConstantes()).toHaveLength(0);
  });
});
