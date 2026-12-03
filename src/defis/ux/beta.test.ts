import { describe, expect, it, vi } from "vitest";
import { aleaCrypto, intervalle90, tirerBeta } from "./beta";
import { aleaReproductible } from "./outils-test";

function moyenne(alpha: number, beta: number, essais = 4000) {
  const alea = aleaReproductible(7);
  let somme = 0;
  for (let i = 0; i < essais; i++) {
    const x = tirerBeta(alpha, beta, alea);
    expect(x).toBeGreaterThan(0);
    expect(x).toBeLessThan(1);
    somme += x;
  }
  return somme / essais;
}

describe("loi Bêta", () => {
  it("tire autour de la moyenne théorique alpha / (alpha + beta)", () => {
    expect(moyenne(1, 1)).toBeCloseTo(0.5, 1);
    expect(moyenne(8, 2)).toBeCloseTo(0.8, 1);
    expect(moyenne(1.5, 6)).toBeCloseTo(0.2, 1);
  });

  it("prend son hasard dans crypto.getRandomValues", () => {
    const espion = vi.spyOn(crypto, "getRandomValues");
    const x = aleaCrypto();
    expect(x).toBeGreaterThan(0);
    expect(x).toBeLessThan(1);
    expect(tirerBeta(2, 2)).toBeLessThan(1);
    expect(espion).toHaveBeenCalled();
    espion.mockRestore();
  });

  it("calcule un intervalle à 90 % qui se resserre avec les observations", () => {
    const sansHistorique = intervalle90(1, 1);
    expect(sansHistorique.bas).toBeCloseTo(0.05, 2);
    expect(sansHistorique.haut).toBeCloseTo(0.95, 2);
    const fourni = intervalle90(300, 700);
    expect(fourni.bas).toBeCloseTo(0.276, 2);
    expect(fourni.haut).toBeCloseTo(0.324, 2);
  });
});
