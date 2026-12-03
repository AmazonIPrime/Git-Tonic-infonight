import { describe, expect, it } from "vitest";
import {
  conformiteGlobale,
  libellePeriodicite,
  lireEtapes,
  lireIdentifiant,
  validerExecution,
  validerProtocole,
} from "./protocoles";

describe("saisie des protocoles", () => {
  it("lit une étape par ligne avec son critère facultatif", () => {
    expect(lireEtapes("Mesurer la tension | tension ≥ 12 V\r\n\n  Nettoyer les panneaux  \nVérifier |  ")).toEqual([
      { libelle: "Mesurer la tension", critere: "tension ≥ 12 V" },
      { libelle: "Nettoyer les panneaux", critere: null },
      { libelle: "Vérifier", critere: null },
    ]);
  });

  it("valide un protocole périodique ou ponctuel", () => {
    expect(validerProtocole({ nom: " Panneaux ", categorie: "énergie", periodicite: "7", etapes: "Nettoyer" })).toEqual({
      nom: "Panneaux",
      categorie: "énergie",
      periodiciteJours: 7,
      etapes: [{ libelle: "Nettoyer", critere: null }],
    });
    expect(validerProtocole({ nom: "Bilan", categorie: "santé", periodicite: "", etapes: "Pouls" })).toMatchObject({
      periodiciteJours: null,
    });
  });

  it("refuse une saisie incomplète ou incohérente", () => {
    const ok = { nom: "Bilan", categorie: "santé", periodicite: "1", etapes: "Pouls" };
    for (const mauvais of [
      { nom: "" },
      { nom: "a".repeat(81) },
      { categorie: "cuisine" },
      { periodicite: "0" },
      { periodicite: "1.5" },
      { periodicite: "366" },
      { periodicite: "abc" },
      { etapes: "" },
      { etapes: undefined },
      { etapes: "| critère sans étape" },
      { etapes: "a".repeat(121) },
      { etapes: `Pouls | ${"a".repeat(121)}` },
      { etapes: "x\n".repeat(31) },
    ]) {
      expect(validerProtocole({ ...ok, ...mauvais })).toBeNull();
    }
  });

  it("lit un identifiant positif", () => {
    expect(lireIdentifiant(" 12 ")).toBe(12);
    for (const v of ["0", "-1", "1.5", "abc", "", undefined, 3]) expect(lireIdentifiant(v)).toBeNull();
  });

  it("décrit la périodicité", () => {
    expect(libellePeriodicite(null)).toBe("Ponctuel");
    expect(libellePeriodicite(1)).toBe("Tous les jours");
    expect(libellePeriodicite(14)).toBe("Tous les 14 jours");
  });
});

describe("exécution d'un protocole", () => {
  it("lit le résultat de chaque étape", () => {
    const saisie = { "etat-0": "conforme", "etat-1": "non_conforme", "remarque-1": " 11,2 V " };
    expect(validerExecution(saisie, 2)).toEqual([
      { conforme: true, remarque: "" },
      { conforme: false, remarque: "11,2 V" },
    ]);
  });

  it("refuse une étape non cochée, une remarque trop longue ou un protocole sans étape", () => {
    expect(validerExecution({ "etat-0": "conforme" }, 2)).toBeNull();
    expect(validerExecution({ "etat-0": "peut-être" }, 1)).toBeNull();
    expect(validerExecution({ "etat-0": "conforme", "remarque-0": "a".repeat(201) }, 1)).toBeNull();
    expect(validerExecution({}, 0)).toBeNull();
  });

  it("n'est conforme que si toutes les étapes le sont", () => {
    const conforme = { conforme: true, remarque: "" };
    expect(conformiteGlobale([conforme, conforme])).toBe(true);
    expect(conformiteGlobale([conforme, { conforme: false, remarque: "" }])).toBe(false);
    expect(conformiteGlobale([])).toBe(false);
  });
});
