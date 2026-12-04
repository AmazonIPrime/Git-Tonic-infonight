import { describe, expect, it } from "vitest";
import { cleStyle, MENTION_ESRI, MONDE, palette, STYLE_CLAIR, STYLE_SOMBRE, styleDe, ZOOM_MIN } from "./style";

describe("styles de la carte", () => {
  it("suit le thème pour le plan et garde le même satellite", () => {
    expect(styleDe("plan", false)).toBe(STYLE_CLAIR);
    expect(styleDe("plan", true)).toBe(STYLE_SOMBRE);
    const satellite = styleDe("satellite", false);
    expect(styleDe("satellite", true)).toBe(satellite);
    expect(satellite).toMatchObject({ version: 8, glyphs: expect.stringContaining("openfreemap") as unknown });
  });

  it("garde en satellite une couche d'eau invisible, pour ne rien poser sur la mer", () => {
    const satellite = styleDe("satellite", false) as { layers: { id: string; paint?: Record<string, unknown> }[] };
    expect(satellite.layers.find((l) => l.id === "eau")).toMatchObject({ "source-layer": "water", paint: { "fill-opacity": 0 } });
  });

  it("crédite Esri sur le satellite, sans préfixe du moteur", () => {
    const satellite = styleDe("satellite", false);
    expect(JSON.stringify(satellite)).toContain("Esri");
    expect(MENTION_ESRI).not.toMatch(/MapLibre/i);
  });

  it("borne le monde et distingue chaque combinaison de fond et de thème", () => {
    expect(MONDE).toEqual([
      [-180, -85],
      [180, 85],
    ]);
    expect(ZOOM_MIN).toBeGreaterThan(1);
    expect(new Set([cleStyle("plan", false), cleStyle("plan", true), cleStyle("satellite", false), cleStyle("satellite", true)]).size).toBe(4);
  });

  it("donne des tracés lisibles sur chaque thème", () => {
    expect(palette(false).lisere).toBe("#FFFFFF");
    expect(palette(true).lisere).toBe("#0B0C0F");
    expect(palette(true).accent).not.toBe(palette(false).accent);
    expect(palette(true).halo).not.toBe(palette(false).halo);
    expect(palette(false).etiquettes).toHaveLength(3);
  });
});
