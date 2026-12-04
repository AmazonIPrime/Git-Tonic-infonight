import { describe, expect, it } from "vitest";
import { completerAltitudes, echantillonner, lireEntreeDecoupage, MAX_POINTS_DECOUPAGE } from "./decoupage-entree";

const p = (lat: number, altitude?: unknown) => ({ lat, lon: 15, ...(altitude === undefined ? {} : { altitude }) });

describe("lireEntreeDecoupage", () => {
  it("lit les points, les altitudes (null si absentes) et les heures", () => {
    expect(lireEntreeDecoupage({ points: [p(-24, 800), p(-24.1, null), p(-24.2)], maxHeuresParJour: 4 })).toEqual({
      points: [
        { lat: -24, lon: 15, altitude: 800 },
        { lat: -24.1, lon: 15, altitude: null },
        { lat: -24.2, lon: 15, altitude: null },
      ],
      maxHeuresParJour: 4,
    });
  });

  it("n'ajoute pas maxHeuresParJour quand il est absent, et ignore les champs en trop", () => {
    const lu = lireEntreeDecoupage({ points: [{ ...p(-24), nom: "x" }, p(-24.1)], autre: 1 });
    expect(lu).toEqual({ points: [{ lat: -24, lon: 15, altitude: null }, { lat: -24.1, lon: 15, altitude: null }] });
    expect(lu).not.toHaveProperty("maxHeuresParJour");
  });

  it.each([
    ["rien", undefined],
    ["null", null],
    ["un texte", "abc"],
    ["points absents", {}],
    ["un seul point", { points: [p(-24)] }],
    ["points non tableau", { points: "x" }],
    ["trop de points", { points: Array.from({ length: MAX_POINTS_DECOUPAGE + 1 }, () => p(-24)) }],
    ["point hors limites", { points: [p(-24), { lat: 95, lon: 15 }] }],
    ["point non objet", { points: [p(-24), 3] }],
    ["altitude en texte", { points: [p(-24), p(-24.1, "12")] }],
    ["altitude infinie", { points: [p(-24), p(-24.1, Infinity)] }],
    ["heures en texte", { points: [p(-24), p(-24.1)], maxHeuresParJour: "6" }],
    ["heures infinies", { points: [p(-24), p(-24.1)], maxHeuresParJour: Infinity }],
  ])("refuse %s", (_nom, corps) => {
    expect(lireEntreeDecoupage(corps)).toBeNull();
  });

  it("accepte exactement le maximum de points", () => {
    expect(lireEntreeDecoupage({ points: Array.from({ length: MAX_POINTS_DECOUPAGE }, () => p(-24)) })?.points).toHaveLength(MAX_POINTS_DECOUPAGE);
  });
});

describe("echantillonner", () => {
  it("garde la liste telle quelle sous le maximum", () => {
    expect(echantillonner([1, 2, 3], 5)).toEqual([1, 2, 3]);
    expect(echantillonner([1, 2, 3], 3)).toEqual([1, 2, 3]);
  });

  it("répartit régulièrement et garde le premier et le dernier", () => {
    const liste = Array.from({ length: 1001 }, (_, i) => i);
    const lot = echantillonner(liste, 11);
    expect(lot).toEqual([0, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000]);
  });

  it("ne renvoie jamais un maximum inférieur à deux éléments", () => {
    expect(echantillonner([1, 2, 3], 1)).toEqual([1, 2, 3]);
  });
});

describe("completerAltitudes", () => {
  it("place les altitudes obtenues sur les seuls points manquants, null si l'API n'en a pas donné", () => {
    const points = [
      { lat: 0, lon: 0, altitude: 5 },
      { lat: 1, lon: 0, altitude: null },
      { lat: 2, lon: 0, altitude: null },
    ];
    expect(completerAltitudes(points, [10, null]).map((x) => x.altitude)).toEqual([5, 10, null]);
    expect(completerAltitudes(points, []).map((x) => x.altitude)).toEqual([5, null, null]);
  });
});
