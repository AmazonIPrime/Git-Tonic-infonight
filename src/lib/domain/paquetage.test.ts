import { describe, expect, it } from "vitest";
import { autonomieRestante, evaluerPaquetage, type Equipement } from "./paquetage";

const base: Equipement = {
  id: "radio",
  nom: "Radio",
  categorie: "communication",
  obligatoire: true,
  present: true,
  operationnel: true,
  charge: 100,
  autonomieHeures: 10,
};

describe("autonomieRestante", () => {
  it("proportionnelle à la charge", () => {
    expect(autonomieRestante({ ...base, charge: 50 })).toBe(5);
  });
  it("borne la charge entre 0 et 100", () => {
    expect(autonomieRestante({ ...base, charge: 150 })).toBe(10);
    expect(autonomieRestante({ ...base, charge: -3 })).toBe(0);
  });
  it("undefined sans batterie", () => {
    expect(autonomieRestante({ ...base, charge: undefined })).toBeUndefined();
  });
});

describe("evaluerPaquetage", () => {
  it("prêt quand tout est présent, opérationnel et chargé", () => {
    const v = evaluerPaquetage([base], { dureeHeures: 8 });
    expect(v.pret).toBe(true);
    expect(v.obligatoiresPrets).toBe(1);
    expect(v.obligatoiresTotal).toBe(1);
  });
  it("signale un obligatoire manquant", () => {
    const v = evaluerPaquetage([{ ...base, present: false }], { dureeHeures: 8 });
    expect(v.pret).toBe(false);
    expect(v.manquants.map((e) => e.id)).toEqual(["radio"]);
  });
  it("signale un objet hors service", () => {
    const v = evaluerPaquetage([{ ...base, operationnel: false }], { dureeHeures: 8 });
    expect(v.horsService).toHaveLength(1);
  });
  it("signale une batterie trop faible pour la durée", () => {
    const v = evaluerPaquetage([{ ...base, charge: 30 }], { dureeHeures: 8 });
    expect(v.aCharger).toHaveLength(1);
    expect(v.obligatoiresPrets).toBe(0);
  });
  it("ignore un facultatif absent", () => {
    const v = evaluerPaquetage([{ ...base, obligatoire: false, present: false }], { dureeHeures: 8 });
    expect(v.pret).toBe(true);
  });
  it("refuse une durée nulle", () => {
    expect(() => evaluerPaquetage([base], { dureeHeures: 0 })).toThrow(RangeError);
    expect(() => evaluerPaquetage([base], { dureeHeures: Number.NaN })).toThrow(RangeError);
  });
});
