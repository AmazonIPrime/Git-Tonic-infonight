import { describe, expect, it } from "vitest";
import {
  distanceMetres,
  estPointGps,
  lireNom,
  lirePointsSaisis,
  MAX_LONGUEUR_NOM,
  MAX_POINTS_TRAJET,
  resumerTrajet,
  troncons,
  vitesseToblerKmH,
  type PointTrajet,
} from "./trajet";

const p = (lat: number, lon: number, altitude: number | null = null): PointTrajet => ({ lat, lon, altitude });

describe("estPointGps", () => {
  it("accepte un point valide", () => {
    expect(estPointGps({ lat: -24.7, lon: 15.3 })).toBe(true);
  });
  it.each([null, "x", { lat: 91, lon: 0 }, { lat: 0, lon: 181 }, { lat: Number.NaN, lon: 0 }, { lat: "1", lon: 2 }])(
    "refuse %o",
    (v) => expect(estPointGps(v)).toBe(false),
  );
});

describe("distanceMetres", () => {
  it("vaut 0 pour un même point", () => {
    expect(distanceMetres(p(-24, 15), p(-24, 15))).toBe(0);
  });
  it("donne environ 111,2 km pour 1 degré de latitude", () => {
    expect(distanceMetres(p(0, 0), p(1, 0))).toBeCloseTo(111_195, -1);
  });
});

describe("vitesseToblerKmH", () => {
  it("culmine vers 6 km/h en légère descente (-5 %)", () => {
    expect(vitesseToblerKmH(-0.05)).toBeCloseTo(6, 5);
  });
  it("vaut environ 5 km/h sur le plat", () => {
    expect(vitesseToblerKmH(0)).toBeCloseTo(5.04, 2);
  });
  it("ralentit en montée", () => {
    expect(vitesseToblerKmH(0.2)).toBeLessThan(vitesseToblerKmH(0));
  });
});

describe("troncons", () => {
  it("calcule le dénivelé quand les altitudes sont connues", () => {
    const [t] = troncons([p(0, 0, 100), p(0.01, 0, 150)]);
    expect(t.deniveleM).toBe(50);
    expect(t.dureeH).toBeGreaterThan(0);
  });
  it("dénivelé inconnu si une altitude manque", () => {
    expect(troncons([p(0, 0, 100), p(0.01, 0)])[0].deniveleM).toBeNull();
  });
  it("un facteur de vitesse plus faible allonge la durée", () => {
    const normal = troncons([p(0, 0), p(0.01, 0)])[0].dureeH;
    expect(troncons([p(0, 0), p(0.01, 0)], 0.5)[0].dureeH).toBeCloseTo(normal * 2, 6);
  });
  it("refuse un facteur nul", () => {
    expect(() => troncons([p(0, 0), p(1, 0)], 0)).toThrow(RangeError);
    expect(() => troncons([p(0, 0), p(1, 0)], Number.NaN)).toThrow(RangeError);
  });
});

describe("resumerTrajet", () => {
  const depart = new Date("2026-12-04T05:00:00Z");
  it("additionne distances, dénivelés et heures de passage", () => {
    const r = resumerTrajet([p(0, 0, 100), p(0.01, 0, 160), p(0.02, 0, 120)], depart);
    expect(r.distanceM).toBeCloseTo(2 * 1112, -1);
    expect(r.deniveleMonteeM).toBe(60);
    expect(r.deniveleDescenteM).toBe(40);
    expect(r.passages).toHaveLength(3);
    expect(r.passages[0]).toEqual(depart);
    expect(r.passages[2].getTime()).toBeCloseTo(depart.getTime() + r.dureeH * 3_600_000, -1);
    expect(r.altitudesIncompletes).toBe(false);
  });
  it("signale des altitudes incomplètes", () => {
    expect(resumerTrajet([p(0, 0), p(0.01, 0, 10)], depart).altitudesIncompletes).toBe(true);
  });
  it("trajet vide : aucun passage", () => {
    const r = resumerTrajet([], depart);
    expect(r.passages).toEqual([]);
    expect(r.dureeH).toBe(0);
  });
});

describe("lirePointsSaisis", () => {
  const deux = JSON.stringify([{ lat: 1, lon: 2 }, { lat: 3, lon: 4, intrus: "x" }]);
  it("garde uniquement lat et lon de points valides", () => {
    expect(lirePointsSaisis(deux)).toEqual([{ lat: 1, lon: 2 }, { lat: 3, lon: 4 }]);
  });
  it.each([
    ["pas une chaîne", 3],
    ["JSON cassé", "[{"],
    ["pas un tableau", "{}"],
    ["un seul point", JSON.stringify([{ lat: 1, lon: 2 }])],
    ["trop de points", JSON.stringify(Array.from({ length: MAX_POINTS_TRAJET + 1 }, () => ({ lat: 0, lon: 0 })))],
    ["point hors bornes", JSON.stringify([{ lat: 1, lon: 2 }, { lat: 100, lon: 0 }])],
  ])("refuse : %s", (_cas, v) => expect(lirePointsSaisis(v)).toBeNull());
});

describe("lireNom", () => {
  it("nettoie les espaces", () => expect(lireNom("  Dune 45 ")).toBe("Dune 45"));
  it.each([null, "", "   ", "x".repeat(MAX_LONGUEUR_NOM + 1)])("refuse %o", (v) => expect(lireNom(v)).toBeNull());
});
