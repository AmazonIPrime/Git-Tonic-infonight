// @vitest-environment node
import { describe, expect, it } from "vitest";
import { enregistrerReponse, lireCarteEnMain, listerObservations, prendreCarte, reposerCarte } from "./donnees";
import { baseEnMemoire } from "./outils-base-test";
import { carte } from "./outils-test";

const radio = carte("batterie:radio");

describe("données du tirage", () => {
  baseEnMemoire();

  it("garde une seule carte en main, sans réutiliser les numéros", () => {
    expect(lireCarteEnMain()).toBeNull();
    prendreCarte("batterie:radio");
    const premiere = lireCarteEnMain()!;
    reposerCarte();
    expect(lireCarteEnMain()).toBeNull();
    prendreCarte("presence:gourde");
    prendreCarte("batterie:radio");
    expect(lireCarteEnMain()!.numero).toBeGreaterThan(premiere.numero);
  });

  it("n'enregistre qu'une réponse par carte tirée", () => {
    prendreCarte(radio.cle);
    const { numero } = lireCarteEnMain()!;
    const date = new Date("2026-12-03T22:00:00Z");
    expect(enregistrerReponse(numero, radio, true, date)).toBe(true);
    expect(enregistrerReponse(numero, radio, false)).toBe(false);
    expect(listerObservations()).toEqual([
      { cle: radio.cle, genre: "batterie", titre: radio.titre, probleme: true, date: date.toISOString() },
    ]);
  });

  it("annule tout si l'écriture échoue", () => {
    prendreCarte(radio.cle);
    const { numero } = lireCarteEnMain()!;
    expect(() => enregistrerReponse(numero, radio, true, new Date(Number.NaN))).toThrow(RangeError);
    expect(lireCarteEnMain()).not.toBeNull();
    expect(listerObservations()).toEqual([]);
  });
});
