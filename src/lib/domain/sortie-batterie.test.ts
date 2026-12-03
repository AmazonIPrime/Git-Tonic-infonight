import { describe, expect, it } from "vitest";
import { CONSOMMATION_PAR_HEURE, MARGE_BATTERIE, evaluerBatterie, lireDuree, lirePourcentage } from "./sortie-batterie";

const HORS_CHARGE = { enCharge: false };

describe("évaluation de la batterie du téléphone", () => {
  it("estime l'autonomie avec la consommation par défaut", () => {
    const e = evaluerBatterie({ niveau: 0.96, ...HORS_CHARGE }, 4);
    expect(e?.autonomieHeures).toBeCloseTo(0.96 / CONSOMMATION_PAR_HEURE);
    expect(e?.source).toBe("estimation");
    expect(e?.heuresAvecMarge).toBe(4 * MARGE_BATTERIE);
    expect(e?.verdict).toBe("suffisant");
    expect(e?.conseil).toMatch(/suffisante/);
  });

  it("utilise le temps de décharge fini donné par le téléphone", () => {
    const e = evaluerBatterie({ niveau: 0.5, enCharge: false, dischargingTime: 3 * 3600 }, 2.5);
    expect(e?.source).toBe("telephone");
    expect(e?.autonomieHeures).toBe(3);
    expect(e?.verdict).toBe("juste");
    // 0,5 en 3 h : 1/6 par heure, × 2,5 h × marge.
    expect(e?.niveauRequis).toBeCloseTo((2.5 * MARGE_BATTERIE) / 6);
    expect(e?.conseil).toMatch(/^Recharger avant de partir, au moins jusqu'à 53 %/);
  });

  it.each([Infinity, 0, null, undefined])("ignore un temps de décharge non fiable (%s)", (dischargingTime) => {
    expect(evaluerBatterie({ niveau: 0.6, enCharge: false, dischargingTime }, 1)?.source).toBe("estimation");
  });

  it("ignore le temps de décharge pendant la charge et conseille d'attendre", () => {
    const e = evaluerBatterie({ niveau: 0.3, enCharge: true, dischargingTime: 7200 }, 3);
    expect(e?.source).toBe("estimation");
    expect(e?.verdict).toBe("insuffisant");
    expect(e?.conseil).toBe("Laisser en charge jusqu'à au moins 45 % avant de partir.");
  });

  it("demande une batterie externe si même la pleine charge ne suffit pas", () => {
    const e = evaluerBatterie({ niveau: 1, ...HORS_CHARGE }, 10);
    expect(e?.verdict).toBe("insuffisant");
    expect(e?.niveauRequis).toBeGreaterThan(1);
    expect(e?.conseil).toMatch(/batterie externe/);
  });

  it.each([
    [-0.1, 1],
    [1.1, 1],
    [Number.NaN, 1],
    [0.5, 0],
    [0.5, Infinity],
  ])("refuse des données hors bornes (niveau %s, %s h)", (niveau, heures) => {
    expect(evaluerBatterie({ niveau, ...HORS_CHARGE }, heures)).toBeNull();
  });
});

describe("lecture des saisies", () => {
  it.each([
    ["80", 0.8],
    [" 12,5 ", 0.125],
    ["0", 0],
    ["100", 1],
    ["", null],
    ["abc", null],
    ["101", null],
    ["-1", null],
  ])("pourcentage %j", (saisie, attendu) => {
    expect(lirePourcentage(saisie)).toBe(attendu);
  });

  it.each([
    ["4", 4],
    ["1,5", 1.5],
    ["0", null],
    ["73", null],
    ["", null],
  ])("durée %j", (saisie, attendu) => {
    expect(lireDuree(saisie)).toBe(attendu);
  });
});
