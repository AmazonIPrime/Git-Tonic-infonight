import { describe, expect, it } from "vitest";
import { chaikin, grilleDepuisPoints, isobandes, surEchantillonner, type GrilleValeurs } from "./isobandes";

/** Grille de nx × ny mailles au pas 1, centres en (i + 0,5) ; la valeur dépend de la colonne et de la ligne. */
function grille(nx: number, ny: number, f: (i: number, j: number) => number): GrilleValeurs {
  const points = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) points.push({ lon: i + 0.5, lat: j + 0.5, v: f(i, j) });
  return grilleDepuisPoints(points, 1, (p) => p.v) as GrilleValeurs;
}

const tousLesPoints = (b: ReturnType<typeof isobandes>) => b.flatMap((x) => x.polygones.flat(3));

describe("grilleDepuisPoints", () => {
  it("retrouve les indices des mailles alignées, sud en ligne 0, et laisse vides les mailles absentes", () => {
    const g = grilleDepuisPoints(
      [
        { lat: -24.75, lon: 15.25, v: 1 },
        { lat: -24.25, lon: 15.75, v: 2 },
      ],
      0.5,
      (p) => p.v,
    );
    expect(g).toMatchObject({ ouest: 15.25, sud: -24.75, nx: 2, ny: 2, pas: 0.5 });
    expect(g?.valeurs[0]).toBe(1);
    expect(g?.valeurs[3]).toBe(2);
    expect(g?.valeurs[1]).toBeNaN();
    expect(g?.valeurs[2]).toBeNaN();
  });

  it("renvoie null sans maille ou avec un pas invalide", () => {
    expect(grilleDepuisPoints([], 1, () => 0)).toBeNull();
    expect(grilleDepuisPoints([{ lat: 0.5, lon: 0.5 }], 0, () => 0)).toBeNull();
  });
});

describe("surEchantillonner", () => {
  it("interpole entre les centres et garde la valeur aux bords des mailles", () => {
    const fine = surEchantillonner(grille(2, 1, (i) => i * 4), 4);
    expect(fine.nx).toBe(8);
    expect(fine.ny).toBe(4);
    // Les deux premiers échantillons sont avant le premier centre : valeur du bord.
    expect(fine.valeurs.slice(0, 8)).toEqual([0, 0, 0.5, 1.5, 2.5, 3.5, 4, 4]);
  });

  it("laisse vide (NaN) ce qui touche une maille sans donnée", () => {
    const fine = surEchantillonner(grille(2, 1, (i) => (i === 0 ? 1 : Number.NaN)), 2);
    expect(fine.valeurs[0]).toBe(1);
    expect(fine.valeurs[3]).toBeNaN();
  });

  it("accepte une grille d'une seule maille", () => {
    expect(surEchantillonner(grille(1, 1, () => 7), 2).valeurs).toEqual([7, 7, 7, 7]);
  });
});

describe("chaikin", () => {
  it("coupe les coins d'un carré et garde l'anneau fermé", () => {
    const carre: [number, number][] = [
      [0, 0],
      [4, 0],
      [4, 4],
      [0, 4],
      [0, 0],
    ];
    const lisse = chaikin(carre, 1);
    expect(lisse).toHaveLength(9);
    expect(lisse[0]).toEqual([1, 0]);
    expect(lisse.at(-1)).toEqual(lisse[0]);
    expect(lisse).not.toContainEqual([0, 0]);
  });

  it("laisse tel quel un anneau dégénéré", () => {
    expect(
      chaikin([
        [0, 0],
        [1, 1],
        [0, 0],
      ]),
    ).toHaveLength(3);
  });
});

describe("isobandes", () => {
  const seuils = [10, 20];

  it("ne trace rien sur une grille plate sous le premier seuil", () => {
    expect(isobandes(grille(4, 4, () => 5), seuils)).toEqual([]);
  });

  it("couvre toute la grille, jusqu'aux bords des mailles, quand elle est plate dans une bande", () => {
    const bandes = isobandes(grille(3, 2, () => 15), seuils);
    expect(bandes.map((b) => b.niveau)).toEqual([1]);
    const lons = tousLesPoints(bandes).filter((_, k) => k % 2 === 0);
    expect(Math.min(...lons)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...lons)).toBeLessThanOrEqual(3);
    expect(Math.max(...lons)).toBeGreaterThan(2.8);
  });

  it("dessine une bosse centrée sur sa maille, en lon/lat, avec la bande haute dans un trou de la bande basse", () => {
    // Bosse à 30 sur la maille (2, 1) d'une grille 5 × 3 à 0 : centre en lon 2,5, lat 1,5.
    const bandes = isobandes(grille(5, 3, (i, j) => (i === 2 && j === 1 ? 30 : 0)), seuils);
    expect(bandes.map((b) => b.niveau)).toEqual([1, 2]);
    const haute = bandes[1].polygones[0][0];
    const lon = haute.reduce((s, p) => s + p[0], 0) / haute.length;
    const lat = haute.reduce((s, p) => s + p[1], 0) / haute.length;
    expect(lon).toBeCloseTo(2.5, 1);
    expect(lat).toBeCloseTo(1.5, 1);
    // La bande basse est un anneau autour : un extérieur et un trou.
    expect(bandes[0].polygones[0]).toHaveLength(2);
    // Formes arrondies : beaucoup plus de sommets qu'un carré.
    expect(haute.length).toBeGreaterThan(12);
  });

  it("place la bosse au bon endroit quand elle est au nord (ligne haute) : pas de retournement nord-sud", () => {
    const bandes = isobandes(grille(3, 4, (_, j) => (j === 3 ? 30 : 0)), seuils);
    const lats = bandes[1].polygones[0][0].map((p) => p[1]);
    expect(Math.min(...lats)).toBeGreaterThan(2.5);
  });

  it("n'étend aucune forme sur une maille sans donnée", () => {
    const bandes = isobandes(grille(4, 1, (i) => (i < 2 ? 30 : Number.NaN)), seuils);
    const lons = tousLesPoints(bandes).filter((_, k) => k % 2 === 0);
    expect(Math.max(...lons)).toBeLessThanOrEqual(2);
  });

  it("met deux bandes séparées pour une selle (deux coins chauds en diagonale)", () => {
    const bandes = isobandes(grille(2, 2, (i, j) => (i === j ? 30 : 0)), [20], 1, 0);
    expect(bandes[0].polygones.length).toBeGreaterThanOrEqual(1);
    expect(tousLesPoints(bandes).every(Number.isFinite)).toBe(true);
  });
});
