import { describe, expect, it } from "vitest";
import { lieuOpenMeteo, MESURE, pointMeteo } from "@/test/meteo-carte";
import {
  calculerGrille,
  categorieUv,
  chaleurRetenue,
  directionCardinale,
  forceBeaufort,
  indiceChaleur,
  lireBornes,
  lireMesures,
  MAX_POINTS,
  niveauChaleur,
  niveauVent,
  resumerVue,
  SEUILS_CHALEUR_C,
} from "./meteo-carte";

const enF = (c: number) => (c * 9) / 5 + 32;
const enC = (f: number) => ((f - 32) * 5) / 9;

describe("lireBornes", () => {
  it("accepte une vue cohérente", () => {
    expect(lireBornes({ nord: "-24", sud: "-25", est: "16", ouest: "15" })).toEqual({ nord: -24, sud: -25, est: 16, ouest: 15 });
  });

  it.each([
    { nord: "-24", sud: "-25", est: "16" },
    { nord: "", sud: "-25", est: "16", ouest: "15" },
    { nord: "abc", sud: "-25", est: "16", ouest: "15" },
    { nord: "-25", sud: "-24", est: "16", ouest: "15" },
    { nord: "-24", sud: "-25", est: "15", ouest: "16" },
    { nord: "91", sud: "-25", est: "16", ouest: "15" },
    { nord: "-24", sud: "-25", est: "181", ouest: "15" },
  ])("refuse %o", (params) => {
    expect(lireBornes(params)).toBeNull();
  });
});

describe("calculerGrille", () => {
  it("aligne les mailles sur un quadrillage fixe, sans maille en trop à cause des flottants", () => {
    expect(calculerGrille({ nord: -24.7, sud: -24.72, est: 15.32, ouest: 15.3 })).toEqual({ pas: 0.1, points: [{ lat: -24.75, lon: 15.35 }] });
  });

  it("prend le pas le plus fin qui reste sous le plafond de points", () => {
    const grille = calculerGrille({ nord: -24, sud: -25.5, est: 16, ouest: 14.5 });
    expect(grille?.pas).toBe(0.5);
    expect(grille?.points).toHaveLength(9);
    expect(grille?.points[0]).toEqual({ lat: -25.25, lon: 14.75 });
  });

  it("reste sous le plafond et refuse une vue trop large", () => {
    const grille = calculerGrille({ nord: -10, sud: -30, est: 30, ouest: 5 });
    expect(grille?.points.length).toBeLessThanOrEqual(MAX_POINTS);
    expect(calculerGrille({ nord: 80, sud: -80, est: 180, ouest: -180 })).toBeNull();
  });
});

describe("lireMesures", () => {
  it("lit un tableau de lieux dans l'ordre et marque l'heure en UTC", () => {
    const mesures = lireMesures([lieuOpenMeteo(), lieuOpenMeteo({ temperature: 41 })], 2);
    expect(mesures?.[0]).toEqual(MESURE);
    expect(mesures?.[1]?.temperature).toBe(41);
  });

  it("lit l'objet unique renvoyé pour un seul point", () => {
    expect(lireMesures(lieuOpenMeteo(), 1)).toEqual([MESURE]);
  });

  it("n'invente rien : point incomplet à null, réponse incohérente refusée", () => {
    const incomplet = lieuOpenMeteo();
    delete (incomplet.current as Partial<typeof incomplet.current>).uv_index;
    expect(lireMesures([incomplet, { current: { uv_index: 1 } }], 2)).toEqual([null, null]);
    expect(lireMesures([lieuOpenMeteo()], 2)).toBeNull();
    expect(lireMesures(null, 1)).toEqual([null]);
  });
});

describe("indice de chaleur NOAA", () => {
  it("retrouve les exemples du NWS : 100 °F à 55 % donne 124 °F, à 15 % donne 96 °F", () => {
    expect(enF(indiceChaleur(enC(100), 55))).toBeCloseTo(124, 0);
    expect(enF(indiceChaleur(enC(100), 15))).toBeCloseTo(96, 0);
  });

  it("utilise la formule simple par temps doux et l'ajustement très humide", () => {
    expect(indiceChaleur(20, 50)).toBeCloseTo(19.4, 1);
    expect(enF(indiceChaleur(enC(84), 95))).toBeGreaterThan(enF(enC(84)));
  });

  it("classe selon les catégories NWS (80, 90, 103, 125 °F)", () => {
    expect(SEUILS_CHALEUR_C.map((s) => Math.round(enF(s)))).toEqual([80, 90, 103, 125]);
    expect(niveauChaleur({ temperature: 22, humidite: 30, ressenti: 21 })).toBe(0);
    expect(niveauChaleur({ temperature: 33, humidite: 20, ressenti: 30 })).toBe(2);
    expect(niveauChaleur({ temperature: 30, humidite: 20, ressenti: 53 })).toBe(4);
  });

  it("ne classe jamais sous la température de l'air : 45 °C sec reste un danger", () => {
    const sec = { temperature: 45, humidite: 5, ressenti: 38 };
    expect(indiceChaleur(45, 5)).toBeLessThan(45);
    expect(chaleurRetenue(sec)).toBe(45);
    expect(niveauChaleur(sec)).toBe(3);
  });
});

describe("vent, UV et direction", () => {
  it("donne la force de Beaufort et le niveau de vent", () => {
    expect(forceBeaufort(0)).toEqual({ force: 0, nom: "calme" });
    expect(forceBeaufort(55)).toEqual({ force: 7, nom: "grand frais" });
    expect(forceBeaufort(130).force).toBe(12);
    expect([30, 40, 61, 62].map(niveauVent)).toEqual([0, 1, 1, 2]);
  });

  it("classe l'UV selon l'OMS après arrondi", () => {
    expect([0, 2.4, 2.6, 6, 8, 10.4, 11].map(categorieUv)).toEqual([0, 0, 1, 2, 3, 3, 4]);
  });

  it("traduit la direction en points cardinaux", () => {
    expect([0, 44, 90, 180, 225, 270, 337, 360, -90].map(directionCardinale)).toEqual(["N", "NE", "E", "S", "SO", "O", "NO", "N", "O"]);
  });
});

describe("resumerVue", () => {
  it("trouve la maille la plus chaude, les points chauds et les maxima", () => {
    const chaud = pointMeteo(1, 1, { temperature: 44, ressenti: 42, rafales: 70, uv: 12 });
    const r = resumerVue([pointMeteo(0, 0), chaud, pointMeteo(2, 2, { temperature: 41, precipitation: 1.2 })]);
    expect(r).toMatchObject({ points: 3, pointsChauds: 2, plusChaud: chaud, niveauChaleurMax: 3, temperatureMax: 44, rafalesMax: 70, uvMax: 12, precipitationMax: 1.2 });
  });

  it("reste vide sans point", () => {
    expect(resumerVue([])).toMatchObject({ points: 0, pointsChauds: 0, plusChaud: null, niveauChaleurMax: 0, ventMax: 0 });
  });
});
