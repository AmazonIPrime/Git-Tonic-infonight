/**
 * Mailles météo vues depuis l'écran : lesquelles sont sur l'eau, lesquelles peuvent porter une étiquette sans être
 * coupées par un bord ni cachées sous un bouton, et laquelle a été touchée. Sans moteur de carte : les fonctions
 * reçoivent la projection et le test d'eau, et se testent seules.
 */
import type { PointGps } from "@/lib/domain/trajet";

export type Rect = { gauche: number; haut: number; droite: number; bas: number };
export type PointEcran = { x: number; y: number };

/** Demi-taille réservée à une étiquette (« 31° », « 58 km/h ») : elle doit tenir entière dans la zone utile. */
export const DEMI_LARGEUR_ETIQUETTE = 30;
export const DEMI_HAUTEUR_ETIQUETTE = 12;

/** Clé d'une maille : son centre, stable d'une réponse à l'autre (quadrillage fixe). */
export const cleMaille = (p: PointGps) => `${p.lat},${p.lon}`;

const chevauche = (a: Rect, b: Rect) => a.gauche < b.droite && b.gauche < a.droite && a.haut < b.bas && b.haut < a.bas;
const contient = (cadre: Rect, r: Rect) => r.gauche >= cadre.gauche && r.droite <= cadre.droite && r.haut >= cadre.haut && r.bas <= cadre.bas;

export type Classement = {
  /** Clés des mailles qui peuvent porter une étiquette. */
  visibles: Set<string>;
  /** Vrai si de nouvelles mailles ont été classées terre ou eau. */
  nouvelles: boolean;
};

/**
 * Classe les mailles visibles à l'écran. Une maille hors de l'écran n'est pas classée (on ne sait pas encore si elle
 * est sur l'eau) : pas d'étiquette tant qu'on ne sait pas. Le classement terre/eau est retenu dans `eau`.
 */
export function classerMailles(
  points: readonly PointGps[],
  projeter: (p: PointGps) => PointEcran,
  estEau: (s: PointEcran) => boolean,
  cadre: Rect,
  obstacles: readonly Rect[],
  eau: Map<string, boolean>,
): Classement {
  const visibles = new Set<string>();
  let nouvelles = false;
  for (const p of points) {
    const s = projeter(p);
    if (s.x < cadre.gauche || s.x > cadre.droite || s.y < cadre.haut || s.y > cadre.bas) continue;
    const cle = cleMaille(p);
    if (!eau.has(cle)) {
      eau.set(cle, estEau(s));
      nouvelles = true;
    }
    if (eau.get(cle)) continue;
    const r = { gauche: s.x - DEMI_LARGEUR_ETIQUETTE, droite: s.x + DEMI_LARGEUR_ETIQUETTE, haut: s.y - DEMI_HAUTEUR_ETIQUETTE, bas: s.y + DEMI_HAUTEUR_ETIQUETTE };
    if (contient(cadre, r) && !obstacles.some((o) => chevauche(o, r))) visibles.add(cle);
  }
  return { visibles, nouvelles };
}

export function memesElements<T>(a: ReadonlySet<T>, b: ReadonlySet<T>): boolean {
  return a.size === b.size && [...a].every((i) => b.has(i));
}

/** Maille dont le carré contient le point touché, null hors de la grille. */
export function mailleTouchee<T extends PointGps>(points: readonly T[], pas: number, p: PointGps): T | null {
  const demi = pas / 2 + 1e-9;
  return points.find((m) => Math.abs(m.lat - p.lat) <= demi && Math.abs(m.lon - p.lon) <= demi) ?? null;
}

/** Rectangles, relatifs à `racine`, des éléments posés sur la carte (en-tête, boutons, feuille, mentions). */
export function obstaclesSur(racine: HTMLElement, elements: Iterable<Element>): Rect[] {
  const base = racine.getBoundingClientRect();
  const rects: Rect[] = [];
  for (const e of elements) {
    const r = e.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    rects.push({ gauche: r.left - base.left, haut: r.top - base.top, droite: r.right - base.left, bas: r.bottom - base.top });
  }
  return rects;
}
