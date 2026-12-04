import { describe, expect, it } from "vitest";
import { CADRE, cadrerTrajet, mercator, TUILE, tuilesDuCadre, urlTuile, ZONE, ZOOM_MAX, ZOOM_MIN, zoomAjuste } from "./projection";

describe("projection web-mercator", () => {
  it("place (0, 0) au centre du monde et borne les pôles", () => {
    expect(mercator({ lat: 0, lon: 0 })).toEqual({ x: 0.5, y: 0.5 });
    expect(mercator({ lat: 0, lon: -180 }).x).toBe(0);
    expect(mercator({ lat: 90, lon: 0 }).y).toBeCloseTo(0, 6);
    expect(mercator({ lat: -90, lon: 0 }).y).toBeCloseTo(1, 6);
  });

  it("choisit le plus grand zoom entier où l'étendue tient dans la zone", () => {
    // 1/1024 du monde : 256 px au zoom 10, la zone fait 256 de large et 78 de haut.
    expect(zoomAjuste(1 / 1024, 0)).toBe(10);
    expect(zoomAjuste(0, 1 / 1024)).toBe(8);
    expect(zoomAjuste(1 / 1024, 1 / 1024)).toBe(8);
  });

  it("borne le zoom : point seul au maximum, étendue démesurée au minimum", () => {
    expect(zoomAjuste(0, 0)).toBe(ZOOM_MAX);
    expect(zoomAjuste(1, 1)).toBe(ZOOM_MIN);
  });
});

describe("tuiles du cadre", () => {
  it("couvre tout le cadre logique avec des tuiles alignées", () => {
    const tuiles = tuilesDuCadre(10, 1000, 2000);
    expect(tuiles[0]).toEqual({ z: 10, x: 3, y: 7, gauche: -232, haut: -208 });
    const xs = new Set(tuiles.map((t) => t.x));
    const ys = new Set(tuiles.map((t) => t.y));
    expect([...xs]).toEqual([3, 4, 5]);
    expect([...ys]).toEqual([7, 8, 9]);
    const derniere = tuiles.at(-1)!;
    expect(derniere.gauche + TUILE).toBeGreaterThanOrEqual(CADRE.largeur);
    expect(derniere.haut + TUILE).toBeGreaterThanOrEqual(CADRE.hauteur);
  });

  it("reboucle x autour du monde et écarte les rangées hors du monde", () => {
    const tuiles = tuilesDuCadre(1, -300, -300);
    expect(tuiles.every((t) => t.y >= 0 && t.y < 2)).toBe(true);
    expect(tuiles.every((t) => t.x >= 0 && t.x < 2)).toBe(true);
    expect(tuiles.find((t) => t.gauche === -212)?.x).toBe(0);
    expect(tuiles.find((t) => t.gauche === 44)?.x).toBe(1);
  });
});

describe("cadrage d'un trajet", () => {
  it("ne cadre rien sans point", () => {
    expect(cadrerTrajet([])).toBeNull();
  });

  it("centre un point seul dans la zone, au zoom maximal", () => {
    const apercu = cadrerTrajet([{ lat: -24.73, lon: 15.29 }])!;
    expect(apercu.zoom).toBe(ZOOM_MAX);
    const centre = { x: (ZONE.gauche + ZONE.droite) / 2, y: (ZONE.haut + ZONE.bas) / 2 };
    expect(apercu.chemin).toBe(`M${centre.x} ${centre.y}`);
    expect(apercu.depart).toEqual(centre);
    expect(apercu.arrivee).toEqual(centre);
  });

  it("fait tenir le tracé dans la zone et donne un chemin SVG du départ à l'arrivée", () => {
    const points = [
      { lat: -24.73, lon: 15.29 },
      { lat: -24.75, lon: 15.35 },
      { lat: -24.8, lon: 15.4 },
    ];
    const apercu = cadrerTrajet(points)!;
    expect(apercu.chemin).toMatch(/^M[\d.]+ [\d.]+ L[\d.]+ [\d.]+ L[\d.]+ [\d.]+$/);
    for (const p of [apercu.depart, apercu.arrivee]) {
      expect(p.x).toBeGreaterThanOrEqual(ZONE.gauche);
      expect(p.x).toBeLessThanOrEqual(ZONE.droite);
      expect(p.y).toBeGreaterThanOrEqual(ZONE.haut);
      expect(p.y).toBeLessThanOrEqual(ZONE.bas);
    }
    expect(apercu.depart.x).toBeLessThan(apercu.arrivee.x);
    expect(apercu.depart.y).toBeLessThan(apercu.arrivee.y);
    expect(apercu.tuiles.length).toBeGreaterThan(0);
    expect(apercu.tuiles.every((t) => t.z === apercu.zoom)).toBe(true);
    expect(apercu.etapes).toEqual([]);
  });

  it("projette les étapes comme le tracé, sans changer le cadre", () => {
    const points = [
      { lat: -24.73, lon: 15.29 },
      { lat: -24.75, lon: 15.35 },
      { lat: -24.8, lon: 15.4 },
    ];
    const sans = cadrerTrajet(points)!;
    const avec = cadrerTrajet(points, [points[1]])!;
    expect(avec.zoom).toBe(sans.zoom);
    expect(avec.chemin).toBe(sans.chemin);
    // L'étape posée sur le 2e point du tracé tombe exactement sur son sommet dans le chemin SVG.
    const sommet = sans.chemin.split(" L")[1];
    expect(`${avec.etapes[0].x} ${avec.etapes[0].y}`).toBe(sommet);
  });
});

describe("adresse des tuiles", () => {
  it("vise les fonds Esri sans clé, topographique en clair et gris foncé en sombre, en {z}/{y}/{x}", () => {
    expect(urlTuile("clair", { z: 3, x: 4, y: 5 })).toBe("https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/3/5/4");
    expect(urlTuile("sombre", { z: 3, x: 4, y: 5 })).toBe(
      "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/3/5/4",
    );
  });
});
