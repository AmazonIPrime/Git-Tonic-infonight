/**
 * Fonds de carte MapLibre et cadre du monde. Ressources publiques de fond de carte, chargées par le navigateur
 * (aucun appel au serveur de l'appli) : vectoriel OpenFreeMap sans clé, imagerie satellite Esri.
 */
import type { LngLatBoundsLike, StyleSpecification } from "maplibre-gl";
import type { Fond } from "./couches";

export const STYLE_CLAIR = "https://tiles.openfreemap.org/styles/liberty";
export const STYLE_SOMBRE = "https://tiles.openfreemap.org/styles/dark";
/** Polices des étiquettes de l'appli : celles des styles OpenFreeMap, servies par le même hôte. */
export const GLYPHES = "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf";
export const POLICE_GRASSE = ["Noto Sans Bold"];
export const TUILES_SATELLITE = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
export const MENTION_ESRI = "Imagerie &copy; Esri, Maxar, Earthstar Geographics et la communauté des utilisateurs SIG";

/** Un seul monde : ni copies à gauche et à droite, ni dézoom au-delà de la planète entière. */
export const MONDE: LngLatBoundsLike = [
  [-180, -85],
  [180, 85],
];
export const ZOOM_MIN = 1.5;
/** Vue de départ (désert du Namib) tant qu'on n'a ni position GPS ni point : simple cadrage, aucune donnée. */
export const VUE_INITIALE = { center: [15.3, -24.75] as [number, number], zoom: 6 };

const SATELLITE: StyleSpecification = {
  version: 8,
  glyphs: GLYPHES,
  sources: {
    satellite: { type: "raster", tiles: [TUILES_SATELLITE], tileSize: 256, maxzoom: 18, attribution: MENTION_ESRI },
  },
  layers: [{ id: "satellite", type: "raster", source: "satellite" }],
};

/** Clé du style affiché : on ne recharge le style que si elle change (le thème change aussi les couleurs des tracés). */
export function cleStyle(fond: Fond, sombre: boolean): string {
  return `${fond}-${sombre ? "sombre" : "clair"}`;
}

const STYLES: Record<string, string | StyleSpecification> = {
  "plan-clair": STYLE_CLAIR,
  "plan-sombre": STYLE_SOMBRE,
  "satellite-clair": SATELLITE,
  "satellite-sombre": SATELLITE,
};

/** Style MapLibre du fond choisi : le plan suit le thème, le satellite est le même en clair et en sombre. */
export function styleDe(fond: Fond, sombre: boolean): string | StyleSpecification {
  return STYLES[cleStyle(fond, sombre)];
}

/** Couleurs des tracés et de la position, en hex : les propriétés de peinture de MapLibre ne lisent pas les variables CSS. */
export type Palette = {
  encre: string;
  anneau: string;
  accent: string;
  lisere: string;
  gris: string;
  position: string;
  bordPosition: string;
};

const CLAIRE: Palette = {
  encre: "#0B0C0F",
  anneau: "#FFFFFF",
  accent: "#1F4FD6",
  lisere: "#FFFFFF",
  gris: "#6B7280",
  position: "#1F6FB2",
  bordPosition: "#FFFFFF",
};
const SOMBRE: Palette = {
  encre: "#F4F5F7",
  anneau: "#0B0C0F",
  accent: "#7D9DFF",
  lisere: "#0B0C0F",
  gris: "#9CA3AF",
  position: "#4C9BE8",
  bordPosition: "#0B0C0F",
};

export function palette(sombre: boolean): Palette {
  return sombre ? SOMBRE : CLAIRE;
}
