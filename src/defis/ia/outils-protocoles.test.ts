// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ajouterProtocole, enregistrerExecution } from "@/lib/data/protocoles";
import { fermerDb } from "@/lib/db/connexion";
import { erreursArguments } from "./arguments";
import { AVERTISSEMENT } from "./commun";
import { OUTILS_PROTOCOLES } from "./outils-protocoles";

const contexte = { jeton: "jeton-de-test-assez-long" };
const outil = OUTILS_PROTOCOLES.find((o) => o.name === "lister_protocoles")!;

function lister(args: Record<string, unknown> = {}) {
  expect(erreursArguments(args, outil.inputSchema)).toEqual([]);
  return outil.executer(args, contexte);
}

const etapes = [{ libelle: "Nettoyer les panneaux", critere: null }];

describe("outil lister_protocoles", () => {
  beforeEach(() => {
    process.env.DB_PATH = ":memory:";
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-10T08:00:00Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
    fermerDb();
    delete process.env.DB_PATH;
  });

  it("est annoncé en lecture seule", () => {
    expect(outil.annotations.readOnlyHint).toBe(true);
    expect(erreursArguments({ urgentsSeulement: "oui" }, outil.inputSchema)).not.toEqual([]);
  });

  it("renvoie une liste vide sans protocole enregistré", async () => {
    expect(await lister()).toMatchObject({ avertissement: AVERTISSEMENT, nombreUrgents: 0, protocoles: [] });
  });

  it("trie par échéance, signale les urgents et nettoie les noms saisis", async () => {
    const panneaux = ajouterProtocole(
      { nom: "Panneaux‮ solaires", categorie: "énergie", periodiciteJours: 2, etapes },
      "2026-12-01T08:00:00Z",
    );
    enregistrerExecution({ protocoleId: panneaux, date: "2026-12-05T08:00:00Z", conforme: true, resultats: [] });
    ajouterProtocole({ nom: "Bilan de santé", categorie: "santé", periodiciteJours: null, etapes }, "2026-12-09T08:00:00Z");
    ajouterProtocole({ nom: "Radio", categorie: "communication", periodiciteJours: 7, etapes }, "2026-12-10T07:00:00Z");

    const resultat = await lister();
    expect(resultat.calculeLe).toBe("2026-12-10T08:00:00.000Z");
    expect(resultat.nombreUrgents).toBe(1);
    expect(resultat.protocoles).toMatchObject([
      { nom: "Panneaux  solaires", urgent: true, echeance: { statut: "en_retard", jours: -3 }, periodicite: "Tous les 2 jours" },
      { nom: "Radio", urgent: false, echeance: { statut: "aujourdhui" } },
      { nom: "Bilan de santé", urgent: false, echeance: { statut: "jamais_fait" }, periodicite: "Ponctuel" },
    ]);
    expect((await lister({ urgentsSeulement: true })).protocoles).toHaveLength(1);
  });
});
