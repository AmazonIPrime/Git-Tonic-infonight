/** Données GeoJSON des couches de l'appli (tracés, position, météo). Fonctions pures : testables sans moteur de carte. */
import { chaleurRetenue, SEUILS_CHALEUR_C, type PointMeteo } from "@/lib/domain/meteo-carte";
import { RAYON_TERRE_M, type PointGps } from "@/lib/domain/trajet";
import { COULEURS_CHALEUR, etiquette, type Couche } from "./couches";
import { grilleDepuisPoints, isobandes } from "./isobandes";
import type { TraceCarte } from "./types";

type Coord = [number, number];
type Geometrie =
  | { type: "Point"; coordinates: Coord }
  | { type: "LineString"; coordinates: Coord[] }
  | { type: "Polygon"; coordinates: Coord[][] }
  | { type: "MultiPolygon"; coordinates: Coord[][][] };
export type Proprietes = Record<string, string | number | boolean>;
export type Entite = { type: "Feature"; geometry: Geometrie; properties: Proprietes };
export type Collection = { type: "FeatureCollection"; features: Entite[] };

/** GeoJSON écrit longitude puis latitude. */
export const coord = (p: PointGps): Coord => [p.lon, p.lat];

export function collection(features: Entite[] = []): Collection {
  return { type: "FeatureCollection", features };
}

const entite = (geometry: Geometrie, properties: Proprietes = {}): Entite => ({ type: "Feature", geometry, properties });

/** Une ligne par liste d'au moins deux points. */
export function lignes(listes: readonly (readonly PointGps[])[]): Collection {
  return collection(listes.filter((l) => l.length > 1).map((l) => entite({ type: "LineString", coordinates: l.map(coord) })));
}

/** Tracés enregistrés ; la couleur propre d'un tracé, s'il en a une, passe en propriété. */
export function lignesTraces(traces: readonly TraceCarte[]): Collection {
  return collection(
    traces
      .filter((t) => t.points.length > 1)
      .map((t) => entite({ type: "LineString", coordinates: t.points.map(coord) }, t.couleur ? { couleur: t.couleur } : {})),
  );
}

export function points(liste: readonly PointGps[]): Collection {
  return collection(liste.map((p, i) => entite({ type: "Point", coordinates: coord(p) }, { rang: i + 1 })));
}

const radians = (d: number) => (d * Math.PI) / 180;
const degres = (r: number) => (r * 180) / Math.PI;

/** Point atteint en partant de `p` sur `distanceM` mètres au cap `capDeg` (sphère terrestre). */
export function destination(p: PointGps, distanceM: number, capDeg: number): PointGps {
  const d = distanceM / RAYON_TERRE_M;
  const cap = radians(capDeg);
  const lat1 = radians(p.lat);
  const lon1 = radians(p.lon);
  const lat2 = Math.asin(Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(cap));
  const lon2 = lon1 + Math.atan2(Math.sin(cap) * Math.sin(d) * Math.cos(lat1), Math.cos(d) - Math.sin(lat1) * Math.sin(lat2));
  return { lat: degres(lat2), lon: degres(lon2) };
}

/** Cercle de `rayonM` mètres autour d'un point, en polygone (la précision du GPS reste juste à tout zoom). */
export function cercleMetres(centre: PointGps, rayonM: number, segments = 64): Entite {
  const anneau: Coord[] = [];
  for (let i = 0; i <= segments; i++) anneau.push(coord(destination(centre, rayonM, (360 * i) / segments)));
  return entite({ type: "Polygon", coordinates: [anneau] });
}

/** Position de l'explorateur. */
export function positionGeo(position: PointGps | null | undefined): Collection {
  return position ? collection([entite({ type: "Point", coordinates: coord(position) })]) : collection();
}

/** Cercle de précision, seulement si la précision est connue et positive. */
export function precisionGeo(position: PointGps | null | undefined, precisionM: number | null | undefined): Collection {
  return position && precisionM && precisionM > 0 ? collection([cercleMetres(position, precisionM)]) : collection();
}

/** Alpha du remplissage et du contour par niveau de chaleur (1 à 4) : doux, plus marqué quand le danger monte. */
const ALPHA_ZONES = [0, 0.22, 0.28, 0.34, 0.4];
const ALPHA_BORDS = [0, 0.35, 0.4, 0.5, 0.6];

/** Couleur hexadécimale (#RRGGBB) avec transparence, lue telle quelle par MapLibre. */
export function rgba(hex: string, alpha: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/**
 * Zones de chaleur en formes lissées : une isobande par niveau (seuils du NWS sur la chaleur retenue), un
 * MultiPolygon chacune. `exclure` écarte une maille (sur l'eau, en satellite) : la forme s'arrête à son bord.
 */
export function zonesMeteo(liste: readonly PointMeteo[], pas: number, exclure: (p: PointMeteo) => boolean = () => false): Collection {
  const grille = grilleDepuisPoints(liste, pas, (p) => (exclure(p) ? Number.NaN : chaleurRetenue(p)));
  if (!grille) return collection();
  return collection(
    isobandes(grille, SEUILS_CHALEUR_C).map(({ niveau, polygones }) =>
      entite(
        { type: "MultiPolygon", coordinates: polygones },
        {
          niveau,
          couleur: rgba(COULEURS_CHALEUR[niveau], ALPHA_ZONES[niveau]),
          bord: rgba(COULEURS_CHALEUR[Math.min(niveau + 1, 4)], ALPHA_BORDS[niveau]),
        },
      ),
    ),
  );
}

const FLECHES = ["↑", "↗", "→", "↘", "↓", "↙", "←", "↖"];

/** Flèche (8 directions) qui pointe vers `rotation` degrés. */
export function fleche(rotation: number): string {
  return FLECHES[Math.round((((rotation % 360) + 360) % 360) / 45) % 8];
}

/**
 * Étiquettes de la couche choisie (texte, ton, ordre de priorité), pour les mailles retenues par `garder`
 * (sur la terre, dans la zone utile de l'écran). Changer de couche ne fait qu'un setData.
 */
export function etiquettesMeteo(liste: readonly PointMeteo[], couche: Couche, garder: (i: number) => boolean = () => true): Collection {
  const features: Entite[] = [];
  liste.forEach((p, i) => {
    const e = garder(i) ? etiquette(p, couche) : null;
    if (!e) return;
    const texte = e.rotation === undefined ? e.texte : `${fleche(e.rotation)} ${e.texte}`;
    features.push(entite({ type: "Point", coordinates: coord(p) }, { i, texte, ton: e.ton, ordre: -e.priorite }));
  });
  return collection(features);
}

/** Emprise [[ouest, sud], [est, nord]] d'une liste de points, null si vide. */
export function emprise(liste: readonly PointGps[]): [Coord, Coord] | null {
  if (liste.length === 0) return null;
  let [o, s, e, n] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of liste) {
    o = Math.min(o, p.lon);
    e = Math.max(e, p.lon);
    s = Math.min(s, p.lat);
    n = Math.max(n, p.lat);
  }
  return [
    [o, s],
    [e, n],
  ];
}

/** Clé de valeur d'une liste de points : recadrer ou recentrer une fois par changement réel, pas à chaque rendu. */
export function cleDePoints(liste: readonly PointGps[]): string {
  return liste.map((p) => `${p.lat},${p.lon}`).join(";");
}
