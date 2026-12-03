// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ajouterProtocole, listerExecutions, listerProtocoles } from "@/lib/data/protocoles";
import { fermerDb } from "@/lib/db/connexion";
import { creer, executer, supprimer } from "./actions";

vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`redirection ${url}`);
  }),
}));

/** Formulaire tel que le navigateur l'envoie à l'action. */
const formulaire = (champs: Record<string, string>) =>
  Object.entries(champs).reduce((f, [cle, valeur]) => {
    f.set(cle, valeur);
    return f;
  }, new FormData());

describe("actions des protocoles", () => {
  beforeEach(() => vi.stubEnv("DB_PATH", ":memory:"));
  afterEach(() => {
    fermerDb();
    vi.unstubAllEnvs();
  });

  it("crée un protocole saisi", async () => {
    await creer(formulaire({ nom: "Bilan", categorie: "santé", periodicite: "1", etapes: "Pouls\nTension | < 14" }));
    const [bilan] = listerProtocoles();
    expect(bilan).toMatchObject({ nom: "Bilan", periodiciteJours: 1, nombreEtapes: 2 });
    expect(Date.now() - Date.parse(bilan.creeLe)).toBeLessThan(60_000);
  });

  it("renvoie vers un message si la saisie est invalide", async () => {
    await expect(creer(formulaire({ nom: "Bilan", categorie: "santé", etapes: "" }))).rejects.toThrow(
      "redirection /protocoles?erreur=saisie",
    );
    expect(listerProtocoles()).toEqual([]);
  });

  it("enregistre une exécution étape par étape", async () => {
    const id = ajouterProtocole({ nom: "Bilan", categorie: "santé", periodiciteJours: 1, etapes: [{ libelle: "Pouls", critere: null }, { libelle: "Tension", critere: "< 14" }] }, "2026-12-03T08:00:00.000Z");
    await executer(formulaire({ protocole: String(id), "etat-0": "conforme", "etat-1": "non_conforme", "remarque-1": "15" }));
    expect(listerExecutions(id)).toMatchObject([{ conforme: false, nonConformes: [{ libelle: "Tension", remarque: "15" }] }]);
    await expect(executer(formulaire({ protocole: String(id), "etat-0": "conforme" }))).rejects.toThrow(
      `redirection /protocoles?protocole=${id}&erreur=execution`,
    );
    for (const protocole of ["999", "abc"]) {
      await expect(executer(formulaire({ protocole }))).rejects.toThrow("redirection /protocoles");
    }
    expect(listerExecutions(id)).toHaveLength(1);
  });

  it("supprime un protocole puis revient à la liste", async () => {
    const id = ajouterProtocole({ nom: "Camp", categorie: "camp", periodiciteJours: null, etapes: [{ libelle: "Tour", critere: null }] }, "2026-12-03T08:00:00.000Z");
    await expect(supprimer(formulaire({ protocole: "abc" }))).rejects.toThrow("redirection /protocoles");
    expect(listerProtocoles()).toHaveLength(1);
    await expect(supprimer(formulaire({ protocole: String(id) }))).rejects.toThrow("redirection /protocoles");
    expect(listerProtocoles()).toEqual([]);
  });
});
