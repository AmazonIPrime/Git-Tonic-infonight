import { describe, expect, it } from "vitest";
import { autonomieRestante, calculerBesoins, evaluerPaquetage, lireSortie, total, validerEquipement, type Equipement, QUANTITE_MAX } from "./sortie";

const base: Equipement = { nom: "x", categorie: "technique", quantite: 1, operationnel: true, batterie: null, autonomie: null };

describe("sortie", () => {
  it("calcule les besoins avec la marge de sécurité", () => {
    expect(calculerBesoins(4, "moderee")).toEqual({ eauLitres: 3.8, vivresKcal: 1250, autonomieHeures: 5 });
  });

  it("déclare prêt un paquetage complet", () => {
    const complet: Equipement[] = [
      { ...base, categorie: "eau", quantite: 5 },
      { ...base, categorie: "vivres", quantite: 2000 },
      { ...base, categorie: "communication", batterie: 100, autonomie: 20 },
      { ...base, categorie: "securite" },
    ];
    expect(evaluerPaquetage(complet, 4, "moderee")).toMatchObject({ pret: true, problemes: [] });
  });

  it("liste tout ce qui manque", () => {
    const verdict = evaluerPaquetage(
      [{ ...base, nom: "Radio", categorie: "communication", operationnel: false, batterie: 10, autonomie: 10 }],
      4,
      "difficile",
    );
    expect(verdict.pret).toBe(false);
    expect(verdict.problemes).toHaveLength(6);
    expect(verdict.problemes).toContain("Radio : batterie pour 1.0 h, il en faut 5 h.");
  });

  it("additionne les quantités sans erreur d'arrondi", () => {
    const eau = (quantite: number): Equipement => ({ ...base, categorie: "eau", quantite });
    expect(evaluerPaquetage([eau(1.1), eau(2.2)], 8, "facile").problemes).toContain(
      "Eau insuffisante : 3.3 L pour 5 L nécessaires.",
    );
  });

  it("totalise seulement le matériel opérationnel de la catégorie", () => {
    const eau: Equipement = { ...base, categorie: "eau", quantite: 2 };
    expect(total([eau, { ...eau, operationnel: false }, base], "eau")).toBe(2);
  });

  it("ignore l'autonomie d'un équipement sans batterie", () => {
    expect(autonomieRestante(base)).toBeNull();
  });

  it("lit les paramètres d'une sortie", () => {
    expect(lireSortie("3", "facile")).toEqual({ heures: 3, difficulte: "facile" });
    for (const [h, d] of [["0", "facile"], ["100", "facile"], ["abc", "facile"], ["3", "extreme"]]) {
      expect(lireSortie(h, d)).toBeNull();
    }
  });

  it("valide une saisie correcte", () => {
    expect(validerEquipement({ nom: " Radio ", categorie: "communication", quantite: "1", batterie: "80", autonomie: "12", operationnel: "on" }))
      .toEqual({ nom: "Radio", categorie: "communication", quantite: 1, operationnel: true, batterie: 80, autonomie: 12 });
    expect(validerEquipement({ nom: "Eau", categorie: "eau", quantite: "2", batterie: "", autonomie: "" }))
      .toMatchObject({ operationnel: false, batterie: null });
  });

  it("refuse une saisie incohérente", () => {
    const ok = { nom: "Radio", categorie: "communication", quantite: "1" };
    for (const mauvais of [
      { nom: "" },
      { nom: "a".repeat(81) },
      { categorie: "autre" },
      { quantite: "0" },
      { quantite: "" },
      { quantite: "abc" },
      { batterie: "50" },
      { batterie: "150", autonomie: "2" },
      { batterie: "50", autonomie: "0" },
    ]) {
      expect(validerEquipement({ ...ok, ...mauvais })).toBeNull();
    }
  });
});

describe("bornes de quantité", () => {
  it.each(Object.entries(QUANTITE_MAX))("%s : accepte %i, refuse au-delà", (categorie, max) => {
    expect(validerEquipement({ nom: "A", categorie, quantite: String(max) })).not.toBeNull();
    expect(validerEquipement({ nom: "A", categorie, quantite: String(max + 1) })).toBeNull();
    expect(validerEquipement({ nom: "A", categorie, quantite: "1e300" })).toBeNull();
  });
});
