import { describe, expect, it } from "vitest";
import { classerMailles, cleMaille, mailleTouchee, memesElements, obstaclesSur } from "./mailles";

const cadre = { gauche: 0, haut: 0, droite: 390, bas: 844 };
/** Projection de test : x = lon, y = lat (en pixels). */
const projeter = (p: { lat: number; lon: number }) => ({ x: p.lon, y: p.lat });

describe("classerMailles", () => {
  it("retient les mailles sur la terre placées entières dans l'écran, hors des obstacles", () => {
    const eau = new Map<string, boolean>();
    const points = [
      { lat: 100, lon: 100 }, // terre, libre
      { lat: 100, lon: 10 }, // coupée par le bord gauche
      { lat: 400, lon: 200 }, // sur l'eau
      { lat: 800, lon: 350 }, // sous un bouton
      { lat: -50, lon: 100 }, // hors de l'écran : pas classée
    ];
    const r = classerMailles(points, projeter, (s) => s.y === 400, cadre, [{ gauche: 320, haut: 760, droite: 390, bas: 844 }], eau);
    expect([...r.visibles]).toEqual([cleMaille(points[0])]);
    expect(r.nouvelles).toBe(true);
    expect(eau.get(cleMaille(points[2]))).toBe(true);
    expect(eau.has(cleMaille(points[4]))).toBe(false);
    // Déjà classées : rien de nouveau, et le test d'eau n'est plus refait.
    const r2 = classerMailles(points.slice(0, 4), projeter, () => {
      throw new Error("pas rappelé");
    }, cadre, [], eau);
    expect(r2.nouvelles).toBe(false);
    expect(r2.visibles.has(cleMaille(points[3]))).toBe(true);
  });
});

describe("mailleTouchee", () => {
  const points = [
    { lat: -24.75, lon: 15.25 },
    { lat: -24.75, lon: 15.75 },
  ];
  it("trouve la maille dont le carré contient le point, null hors de la grille", () => {
    expect(mailleTouchee(points, 0.5, { lat: -24.6, lon: 15.6 })).toBe(points[1]);
    expect(mailleTouchee(points, 0.5, { lat: -24.4, lon: 15.6 })).toBeNull();
  });
});

describe("memesElements", () => {
  it("compare deux ensembles", () => {
    expect(memesElements(new Set([1, 2]), new Set([2, 1]))).toBe(true);
    expect(memesElements(new Set([1]), new Set([2]))).toBe(false);
    expect(memesElements(new Set([1]), new Set([1, 2]))).toBe(false);
  });
});

describe("obstaclesSur", () => {
  it("donne les rectangles relatifs à la carte et ignore les éléments masqués", () => {
    const racine = document.createElement("div");
    racine.getBoundingClientRect = () => ({ left: 10, top: 20, right: 400, bottom: 864, width: 390, height: 844 }) as DOMRect;
    const visible = document.createElement("div");
    visible.getBoundingClientRect = () => ({ left: 10, top: 20, right: 110, bottom: 80, width: 100, height: 60 }) as DOMRect;
    const masque = document.createElement("div");
    expect(obstaclesSur(racine, [visible, masque])).toEqual([{ gauche: 0, haut: 0, droite: 100, bas: 60 }]);
  });
});
