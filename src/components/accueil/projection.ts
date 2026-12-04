/**
 * Aperçu d'un trajet sans moteur de carte : projection web-mercator, zoom qui fait tenir le tracé, tuiles raster à poser
 * et chemin SVG. Module pur : tout se calcule dans un cadre LOGIQUE fixe, que le composant étire à la taille de la carte.
 */
import type { PointGps } from "@/lib/domain/trajet";

/** Côté d'une tuile web-mercator, en unités logiques. */
export const TUILE = 256;
/** Cadre logique de l'aperçu (3:2). Le composant le pose « en couverture » : rogné sur les côtés, jamais en haut. */
export const CADRE = { largeur: 480, hauteur: 320 } as const;
/**
 * Zone où le tracé doit tenir : la partie du cadre visible dans l'image de la carte (bandeau de 160 px de haut, posé
 * en couverture), quelle que soit la largeur de la carte (280 à 600 px) : au pire les 133 premières unités en hauteur.
 */
export const ZONE = { gauche: 64, droite: 416, haut: 22, bas: 116 } as const;
export const ZOOM_MIN = 0;
/** Trajet d'un seul point ou boîte nulle : on ne descend pas sous l'échelle d'une rue. */
export const ZOOM_MAX = 15;
/** Latitude limite du web-mercator. */
const LAT_MAX = 85.051_128_78;

export type PointPlan = { x: number; y: number };
export type Tuile = { z: number; x: number; y: number; gauche: number; haut: number };
export type Apercu = { zoom: number; tuiles: Tuile[]; chemin: string; depart: PointPlan; arrivee: PointPlan; etapes: PointPlan[] };
export type FondTuiles = "clair" | "sombre";

/** Coordonnées mercator normalisées : (0, 0) = coin nord-ouest du monde, (1, 1) = coin sud-est. */
export function mercator({ lat, lon }: PointGps): PointPlan {
  const phi = (Math.max(-LAT_MAX, Math.min(LAT_MAX, lat)) * Math.PI) / 180;
  return {
    x: (lon + 180) / 360,
    y: (1 - Math.log(Math.tan(phi) + 1 / Math.cos(phi)) / Math.PI) / 2,
  };
}

/** Plus grand zoom entier où une étendue (dx, dy, en mercator normalisé) tient dans la zone, borné à [ZOOM_MIN, ZOOM_MAX]. */
export function zoomAjuste(dx: number, dy: number): number {
  const largeur = ZONE.droite - ZONE.gauche;
  const hauteur = ZONE.bas - ZONE.haut;
  const echelle = Math.min(largeur / (dx * TUILE), hauteur / (dy * TUILE));
  return Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, Math.floor(Math.log2(echelle))));
}

const arrondi = (v: number) => Math.round(v * 10) / 10;

/** Tuiles qui couvrent le cadre logique ; x reboucle autour du monde, les rangées hors du monde sont écartées. */
export function tuilesDuCadre(z: number, origineX: number, origineY: number): Tuile[] {
  const n = 2 ** z;
  const tuiles: Tuile[] = [];
  const premiereY = Math.max(0, Math.floor(origineY / TUILE));
  const derniereY = Math.min(n - 1, Math.ceil((origineY + CADRE.hauteur) / TUILE) - 1);
  const premiereX = Math.floor(origineX / TUILE);
  const derniereX = Math.ceil((origineX + CADRE.largeur) / TUILE) - 1;
  for (let ty = premiereY; ty <= derniereY; ty++) {
    for (let tx = premiereX; tx <= derniereX; tx++) {
      tuiles.push({ z, x: ((tx % n) + n) % n, y: ty, gauche: arrondi(tx * TUILE - origineX), haut: arrondi(ty * TUILE - origineY) });
    }
  }
  return tuiles;
}

/**
 * Cadre le trajet dans la zone utile : zoom, tuiles, chemin SVG, extrémités et étapes (projetées comme le tracé, sur
 * lequel elles se trouvent : elles ne changent pas le cadre). null sans aucun point.
 */
export function cadrerTrajet(points: readonly PointGps[], etapes: readonly PointGps[] = []): Apercu | null {
  if (points.length === 0) return null;
  const plan = points.map(mercator);
  const xs = plan.map((p) => p.x);
  const ys = plan.map((p) => p.y);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const zoom = zoomAjuste(maxX - minX, maxY - minY);
  const monde = TUILE * 2 ** zoom;
  const origineX = ((minX + maxX) / 2) * monde - (ZONE.gauche + ZONE.droite) / 2;
  const origineY = ((minY + maxY) / 2) * monde - (ZONE.haut + ZONE.bas) / 2;
  const projeter = (p: PointPlan) => ({ x: arrondi(p.x * monde - origineX), y: arrondi(p.y * monde - origineY) });
  const cadre = plan.map(projeter);
  const chemin = cadre.map((p, i) => `${i === 0 ? "M" : "L"}${p.x} ${p.y}`).join(" ");
  return {
    zoom,
    tuiles: tuilesDuCadre(zoom, origineX, origineY),
    chemin,
    depart: cadre[0],
    arrivee: cadre[cadre.length - 1],
    etapes: etapes.map((e) => projeter(mercator(e))),
  };
}

/**
 * Fonds raster Esri sans clé (déjà employés par la carte pour le satellite) : topographique en clair (le relief des dunes
 * se lit), gris foncé en sombre. Les fonds Carto renvoient désormais un filigrane « API KEY REQUIRED » sans clé.
 */
const SERVICES: Record<FondTuiles, string> = { clair: "World_Topo_Map", sombre: "Canvas/World_Dark_Gray_Base" };

/** Tuile raster Esri : l'ordre de l'adresse est {z}/{y}/{x}. */
export function urlTuile(fond: FondTuiles, { z, x, y }: Pick<Tuile, "z" | "x" | "y">): string {
  return `https://server.arcgisonline.com/ArcGIS/rest/services/${SERVICES[fond]}/MapServer/tile/${z}/${y}/${x}`;
}
