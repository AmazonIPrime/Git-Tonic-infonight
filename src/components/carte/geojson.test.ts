import { describe, expect, it } from "vitest";
import { distanceMetres } from "@/lib/domain/trajet";
import { pointMeteo } from "@/test/meteo-carte";
import {
  cercleMetres,
  cleDePoints,
  collection,
  destination,
  emprise,
  etiquettesMeteo,
  fleche,
  lignes,
  lignesTraces,
  points,
  positionGeo,
  precisionGeo,
  rgba,
  zonesMeteo,
} from "./geojson";

const a = { lat: -24.7, lon: 15.3 };
const b = { lat: -24.8, lon: 15.4 };

describe("lignes et points", () => {
  it("écrit longitude puis latitude et ignore les listes d'un seul point", () => {
    const l = lignes([[a, b], [a]]);
    expect(l.features).toHaveLength(1);
    expect(l.features[0].geometry).toEqual({ type: "LineString", coordinates: [[15.3, -24.7], [15.4, -24.8]] });
    expect(points([a, b]).features.map((f) => f.properties.rang)).toEqual([1, 2]);
  });

  it("garde la couleur propre d'un tracé enregistré", () => {
    const t = lignesTraces([
      { id: 1, points: [a, b], couleur: "#123456" },
      { id: 2, points: [a, b] },
      { id: 3, points: [a] },
    ]);
    expect(t.features.map((f) => f.properties)).toEqual([{ couleur: "#123456" }, {}]);
  });
});

describe("position et précision", () => {
  it("trace un cercle dont chaque sommet est au rayon demandé", () => {
    const cercle = cercleMetres(a, 250, 16);
    const anneau = cercle.geometry.type === "Polygon" ? cercle.geometry.coordinates[0] : [];
    expect(anneau).toHaveLength(17);
    for (const [lon, lat] of anneau) expect(distanceMetres(a, { lat, lon })).toBeCloseTo(250, 0);
    expect(distanceMetres(a, destination(a, 1000, 90))).toBeCloseTo(1000, 0);
  });

  it("n'affiche rien sans position ni précision", () => {
    expect(positionGeo(null).features).toHaveLength(0);
    expect(positionGeo(a).features).toHaveLength(1);
    expect(precisionGeo(a, null).features).toHaveLength(0);
    expect(precisionGeo(a, 0).features).toHaveLength(0);
    expect(precisionGeo(null, 20).features).toHaveLength(0);
    expect(precisionGeo(a, 20).features).toHaveLength(1);
  });
});

describe("météo en couches", () => {
  const chaud = pointMeteo(-24.75, 15.25, { temperature: 44, ressenti: 42 });
  const doux = pointMeteo(-24.75, 15.75, { temperature: 22, ressenti: 21 });

  it("dessine des formes par niveau de chaleur (et rien sous la prudence), couleur douce et contour plus foncé", () => {
    expect(zonesMeteo([doux], 0.5).features).toHaveLength(0);
    expect(zonesMeteo([], 0.5).features).toHaveLength(0);
    const z = zonesMeteo([chaud, doux], 0.5);
    expect(z.features.map((f) => f.properties.niveau)).toEqual([1, 2, 3]);
    expect(z.features[2].geometry.type).toBe("MultiPolygon");
    expect(z.features[2].properties.couleur).toBe("rgba(180, 68, 44, 0.34)");
    expect(z.features[2].properties.bord).toBe("rgba(107, 36, 21, 0.5)");
    // Écarter la maille chaude (sur l'eau, en satellite) efface ses formes.
    expect(zonesMeteo([chaud, doux], 0.5, (p) => p === chaud).features).toHaveLength(0);
  });

  it("porte le texte, le ton et l'ordre (plus chaud d'abord) dans chaque étiquette retenue", () => {
    const t = etiquettesMeteo([chaud, doux], "temperature");
    expect(t.features.map((f) => f.properties.texte)).toEqual(["44°", "22°"]);
    expect(t.features[0].properties).toMatchObject({ i: 0, ton: 2 });
    expect(t.features[0].properties.ordre).toBeLessThan(t.features[1].properties.ordre as number);
    expect(etiquettesMeteo([doux], "vent").features[0].properties.texte).toBe("↑ 15\u00A0km/h");
    expect(etiquettesMeteo([doux], "aucune").features).toHaveLength(0);
    expect(etiquettesMeteo([chaud, doux], "temperature", (i) => i === 1).features.map((f) => f.properties.texte)).toEqual(["22°"]);
  });

  it("écrit une couleur hexadécimale avec sa transparence", () => {
    expect(rgba("#EFC75E", 0.22)).toBe("rgba(239, 199, 94, 0.22)");
  });

  it("oriente la flèche du vent sur huit directions", () => {
    expect([0, 44, 90, 180, 270, 359, -90, 720].map(fleche)).toEqual(["↑", "↗", "→", "↓", "←", "↑", "←", "↑"]);
  });
});

describe("cadrage", () => {
  it("donne l'emprise d'une liste, null si vide", () => {
    expect(emprise([])).toBeNull();
    expect(emprise([a, b])).toEqual([
      [15.3, -24.8],
      [15.4, -24.7],
    ]);
  });

  it("donne une clé de valeur stable", () => {
    expect(cleDePoints([a, b])).toBe(cleDePoints([{ ...a }, { ...b }]));
    expect(cleDePoints([a])).not.toBe(cleDePoints([b]));
    expect(collection().features).toEqual([]);
  });
});
