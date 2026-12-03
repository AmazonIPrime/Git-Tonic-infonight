/**
 * Zones de chaleur en formes lissées (isobandes) à partir de la grille réelle des mailles météo.
 * Fonctions pures : grille régulière reconstituée, sur-échantillonnage bilinéaire, contours par seuils (d3-contour,
 * marching squares), lissage de Chaikin. Aucune valeur n'est inventée : une maille sans donnée reste vide, et la
 * forme s'arrête à son bord.
 */
import { contours } from "d3-contour";

type Coord = [number, number];
type Anneau = Coord[];
/** Polygone GeoJSON : anneau extérieur puis trous, en [lon, lat]. */
export type Polygone = Anneau[];

/** Grille régulière, ligne 0 au sud, colonne 0 à l'ouest ; NaN pour une maille sans donnée. */
export type GrilleValeurs = { ouest: number; sud: number; pas: number; nx: number; ny: number; valeurs: number[] };

/** Les centres des mailles sont en (i + 0,5) × pas : on retrouve l'indice entier de la maille. */
const indice = (v: number, pas: number) => Math.round(v / pas - 0.5);

/**
 * Reconstitue la grille régulière des mailles reçues (alignées sur le quadrillage fixe du serveur).
 * `valeur` renvoie NaN pour écarter une maille (sans donnée, ou sur l'eau). null si aucune maille.
 */
export function grilleDepuisPoints<T extends { lat: number; lon: number }>(points: readonly T[], pas: number, valeur: (p: T) => number): GrilleValeurs | null {
  if (points.length === 0 || Number.isNaN(pas) || pas <= 0) return null;
  const is = points.map((p) => indice(p.lon, pas));
  const js = points.map((p) => indice(p.lat, pas));
  const [i0, i1, j0, j1] = [Math.min(...is), Math.max(...is), Math.min(...js), Math.max(...js)];
  const nx = i1 - i0 + 1;
  const ny = j1 - j0 + 1;
  const valeurs = new Array<number>(nx * ny).fill(Number.NaN);
  points.forEach((p, k) => {
    valeurs[(js[k] - j0) * nx + (is[k] - i0)] = valeur(p);
  });
  return { ouest: (i0 + 0.5) * pas, sud: (j0 + 0.5) * pas, pas, nx, ny, valeurs };
}

const borne = (v: number, max: number) => Math.min(Math.max(v, 0), max);
/** Moyenne pondérée de deux valeurs ; un poids nul ignore sa valeur (une maille vide voisine ne contamine pas un bord exact). */
const melange = (a: number, b: number, t: number) => {
  if (t === 0) return a;
  if (t === 1) return b;
  return a * (1 - t) + b * t;
};

/**
 * Sur-échantillonnage bilinéaire (× facteur) qui couvre les mailles jusqu'à leurs bords : l'échantillon s est au
 * point u = (s + 0,5) / facteur − 0,5 de la grille d'origine, ramené dans la grille aux bords. Un coin sans donnée
 * rend l'échantillon vide (NaN) : on ne comble pas un trou.
 */
export function surEchantillonner(g: GrilleValeurs, facteur: number): { nx: number; ny: number; valeurs: number[] } {
  const nx = g.nx * facteur;
  const ny = g.ny * facteur;
  const valeurs = new Array<number>(nx * ny);
  const lire = (i: number, j: number) => g.valeurs[j * g.nx + i];
  for (let t = 0; t < ny; t++) {
    const v = borne((t + 0.5) / facteur - 0.5, g.ny - 1);
    const j = Math.min(Math.floor(v), Math.max(g.ny - 2, 0));
    const fy = v - j;
    for (let s = 0; s < nx; s++) {
      const u = borne((s + 0.5) / facteur - 0.5, g.nx - 1);
      const i = Math.min(Math.floor(u), Math.max(g.nx - 2, 0));
      const fx = u - i;
      const i2 = Math.min(i + 1, g.nx - 1);
      const j2 = Math.min(j + 1, g.ny - 1);
      valeurs[t * nx + s] = melange(melange(lire(i, j), lire(i2, j), fx), melange(lire(i, j2), lire(i2, j2), fx), fy);
    }
  }
  return { nx, ny, valeurs };
}

/** Lissage de Chaikin d'un anneau fermé (premier point = dernier) : coins coupés au quart, forme arrondie. */
export function chaikin(anneau: readonly Coord[], passes = 2): Anneau {
  let courant: Anneau = anneau.slice(0, -1);
  if (courant.length < 3) return anneau.slice();
  for (let n = 0; n < passes; n++) {
    const suivant: Anneau = [];
    courant.forEach((a, k) => {
      const b = courant[(k + 1) % courant.length];
      suivant.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]], [0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]]);
    });
    courant = suivant;
  }
  return [...courant, courant[0]];
}

export type Isobande = { niveau: number; polygones: Polygone[] };

/**
 * Bandes de niveau : la bande k (1 à seuils.length) couvre seuil[k-1] ≤ valeur < seuil[k], la dernière n'a pas de
 * plafond. Chaque bande est contourée d'un coup comme la zone où min(v − bas, haut − v) ≥ 0 : deux bandes voisines
 * partagent exactement la même frontière, sans chevauchement ni jour entre elles.
 */
export function isobandes(g: GrilleValeurs, seuils: readonly number[], facteur = 4, passes = 2): Isobande[] {
  const fine = surEchantillonner(g, facteur);
  const pasFin = g.pas / facteur;
  const generateur = contours().size([fine.nx, fine.ny]).smooth(true);
  // Coordonnée de contour c (bord de pixel en 0) : point u = c / facteur − 0,5 de la grille d'origine.
  const versLonLat = ([x, y]: number[]): Coord => [g.ouest + (x - facteur / 2) * pasFin, g.sud + (y - facteur / 2) * pasFin];
  const bandes: Isobande[] = [];
  seuils.forEach((bas, k) => {
    const haut = seuils[k + 1] ?? Number.POSITIVE_INFINITY;
    const ecart = fine.valeurs.map((v) => Math.min(v - bas, haut - v));
    const forme = generateur.contour(ecart, 0);
    const polygones = forme.coordinates.map((polygone) => polygone.map((anneau) => chaikin(anneau.map(versLonLat), passes)));
    if (polygones.length > 0) bandes.push({ niveau: k + 1, polygones });
  });
  return bandes;
}
