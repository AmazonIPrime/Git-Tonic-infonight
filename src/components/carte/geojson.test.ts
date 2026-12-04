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

  it("dessine un nuage par palier de température, du froid au chaud, couleur douce et contour plus marqué", () => {
    expect(zonesMeteo([], 0.5).features).toHaveLength(0);
    const z = zonesMeteo([chaud, doux], 0.5);
    // 22 °C (palier 20) puis 44 °C, dont la chaleur retenue passe 45 °C (dernier palier), et, entre eux, les paliers que le dégradé traverse.
    const niveaux = z.features.map((f) => f.properties.niveau as number);
    expect(niveaux).toEqual([...niveaux].sort((x, y) => x - y));
    expect(niveaux[0]).toBe(5);
    expect(niveaux.at(-1)).toBe(10);
    expect(z.features.every((f) => f.geometry.type === "MultiPolygon")).toBe(true);
    // Dernier palier : rouge sombre, 0,4 de transparence ; contour à 0,55.
    const chaudNuage = z.features.find((f) => f.properties.niveau === 10);
    expect(chaudNuage?.properties.couleur).toBe("rgba(154, 27, 34, 0.4)");
    expect(chaudNuage?.properties.bord).toBe("rgba(154, 27, 34, 0.55)");
    // Écarter la maille chaude (sur l'eau, en satellite) efface ses formes.
    expect(zonesMeteo([chaud, doux], 0.5, (p) => p === chaud).features.map((f) => f.properties.niveau)).toEqual([5]);
  });

  // Non-régression : la carte restait vide sous 27 °C (premier seuil du NWS). Relevé réel de la prod, Namib avant l'aube.
  it("colore la carte même par temps frais : mailles de 15 à 18 °C = des nuages vert à turquoise, jamais une carte vide", () => {
    const frais = [
      pointMeteo(-25.5, 14.5, { temperature: 14.6, ressenti: 8.3, humidite: 86 }),
      pointMeteo(-25.5, 15.5, { temperature: 17.6, ressenti: 13.6, humidite: 35 }),
      pointMeteo(-24.5, 14.5, { temperature: 16.8, ressenti: 13.2, humidite: 32 }),
      pointMeteo(-24.5, 15.5, { temperature: 17.1, ressenti: 14.9, humidite: 30 }),
    ];
    const z = zonesMeteo(frais, 1);
    expect(z.features.length).toBeGreaterThan(0);
    expect(z.features.every((f) => f.geometry.type === "MultiPolygon")).toBe(true);
    // Bleu-vert au-dessous de 15 °C, vert au-dessus : le froid se lit autrement que le chaud.
    const couleurs = z.features.map((f) => f.properties.couleur);
    expect(couleurs).toContain("rgba(109, 187, 176, 0.4)");
    expect(couleurs).toContain("rgba(156, 207, 119, 0.4)");
    // Une maille écartée (sur l'eau) ne colore rien.
    expect(zonesMeteo(frais, 1, () => true).features).toHaveLength(0);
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
