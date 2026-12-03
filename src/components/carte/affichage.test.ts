import { afterEach, describe, expect, it, vi } from "vitest";
import { enPixels, estSombre, grandEcran, mouvementReduit, taillePoliceRacine } from "./affichage";

afterEach(() => {
  document.documentElement.classList.remove("sombre");
  vi.unstubAllGlobals();
});

describe("thème de la carte", () => {
  it("lit la classe sombre posée sur <html>", () => {
    expect(estSombre()).toBe(false);
    document.documentElement.classList.add("sombre");
    expect(estSombre()).toBe(true);
  });
});

describe("préférences de l'écran", () => {
  it("se passe de matchMedia quand il manque", () => {
    expect(mouvementReduit()).toBe(false);
    expect(grandEcran()).toBe(false);
  });

  it("lit prefers-reduced-motion et la largeur", () => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("reduce") }));
    expect(mouvementReduit()).toBe(true);
    expect(grandEcran()).toBe(false);
  });
});

describe("enPixels", () => {
  it("convertit px, rem et em, et rend 0 pour le reste", () => {
    expect(enPixels("6rem")).toBe(96);
    expect(enPixels(" 80px ")).toBe(80);
    expect(enPixels("2em", 10)).toBe(20);
    expect(enPixels("12")).toBe(12);
    expect(enPixels("calc(1rem + 2px)")).toBe(0);
  });

  it("lit la taille de police racine", () => {
    expect(taillePoliceRacine()).toBeGreaterThan(0);
  });
});
