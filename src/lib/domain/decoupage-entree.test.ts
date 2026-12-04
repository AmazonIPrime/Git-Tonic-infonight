import { describe, expect, it } from "vitest";
import { distanceMetres } from "./trajet";
import {
  altitudesSurLaRoute,
  completerAltitudes,
  echantillonner,
  indicesEchantillon,
  lireEntreeDecoupage,
  MAX_POINTS_DECOUPAGE,
  routeJusqua,
} from "./decoupage-entree";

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
    ["altitude impossible (relevé faux)", { points: [p(-24), p(-24.1, 1e7)] }],
    ["altitude sous le niveau de la mer de plus de 500 m", { points: [p(-24), p(-24.1, -600)] }],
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

describe("indicesEchantillon", () => {
  it("tous les indices sous le maximum, répartis régulièrement au-delà", () => {
    expect(indicesEchantillon(3, 5)).toEqual([0, 1, 2]);
    expect(indicesEchantillon(1001, 11)).toEqual([0, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000]);
  });
});

describe("altitudesSurLaRoute", () => {
  /** Route de 11 points tous les 0,01° vers le sud, altitudes inconnues. */
  const route = Array.from({ length: 11 }, (_, i) => ({ lat: -24 - i * 0.01, lon: 15, altitude: null as number | null }));

  it("interpole entre deux relevés voisins selon la distance, et garde toute la géométrie", () => {
    const indices = [0, 5, 10];
    const echantillon = [route[0], route[5], route[10]].map((q, k) => ({ ...q, altitude: [100, 200, 100][k] }));
    const r = altitudesSurLaRoute(route, indices, echantillon);
    expect(r).toHaveLength(11);
    expect(r.map((q) => q.altitude)).toEqual([100, 120, 140, 160, 180, 200, 180, 160, 140, 120, 100].map((v) => expect.closeTo(v, 6)));
    expect(r.map((q) => [q.lat, q.lon])).toEqual(route.map((q) => [q.lat, q.lon]));
    expect(route.every((q) => q.altitude === null)).toBe(true);
  });

  it("un relevé manquant : les points voisins plus loin que le pas restent sans altitude, jamais supposée", () => {
    const echantillon = [route[0], route[5], route[10]].map((q, k) => ({ ...q, altitude: [100, null, 100][k] }));
    const r = altitudesSurLaRoute(route, [0, 5, 10], echantillon);
    expect(r.map((q) => q.altitude !== null)).toEqual([true, false, false, false, false, false, false, false, false, false, true]);
  });

  it("un échantillon complet (route courte) : rien à interpoler", () => {
    const echantillon = route.map((q, i) => ({ ...q, altitude: i }));
    expect(altitudesSurLaRoute(route, route.map((_, i) => i), echantillon).map((q) => q.altitude)).toEqual(echantillon.map((q) => q.altitude));
  });

  it("des points confondus : pas de division par zéro", () => {
    const fixe = [0, 1, 2].map(() => ({ lat: -24, lon: 15, altitude: null as number | null }));
    const r = altitudesSurLaRoute(fixe, [0, 2], [{ ...fixe[0], altitude: 50 }, { ...fixe[2], altitude: 80 }]);
    expect(r.map((q) => q.altitude)).toEqual([50, 50, 80]);
  });
});

describe("routeJusqua", () => {
  const route = Array.from({ length: 11 }, (_, i) => ({ lat: -24 - i * 0.01, lon: 15 }));
  const longueur = (r: typeof route) => r.slice(1).reduce((s, q, i) => s + distanceMetres(r[i], q), 0);

  it("coupe la route à la distance voulue, dernier point interpolé exactement", () => {
    const r = routeJusqua(route, 3500);
    expect(longueur(r)).toBeCloseTo(3500, 3);
    expect(r.length).toBeLessThan(route.length);
  });

  it("au-delà de la fin, ou à la fin : la route entière ; à zéro : le départ seul (deux fois)", () => {
    expect(routeJusqua(route, 1e9)).toEqual(route);
    expect(routeJusqua(route, longueur(route))).toEqual(route);
    expect(routeJusqua(route, 0)).toEqual([route[0], route[0]]);
  });
});
