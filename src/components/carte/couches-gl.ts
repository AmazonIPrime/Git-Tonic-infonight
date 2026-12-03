/**
 * Sources et couches GL de l'appli, posées sur le fond de carte. Installées à chaque chargement de style
 * (premier affichage, bascule clair/sombre, satellite) avec les dernières données ; ensuite, seules les
 * données changent (setData), jamais les couches.
 */
import type { GeoJSONSource, LayerSpecification, Map as CarteGl } from "maplibre-gl";
import { collection, type Collection } from "./geojson";
import { POLICE_GRASSE, type Palette } from "./style";

export const SOURCES = {
  meteoZones: "appli-meteo-zones",
  traces: "appli-traces",
  itineraire: "appli-itineraire",
  trajet: "appli-trajet",
  trajetPoints: "appli-trajet-points",
  precision: "appli-precision",
  position: "appli-position",
  meteoEtiquettes: "appli-meteo-etiquettes",
} as const;

export type IdSource = (typeof SOURCES)[keyof typeof SOURCES];
export type DonneesCarte = Record<IdSource, Collection>;

/** Couches touchables pour afficher le détail d'une maille météo. */
export const COUCHES_METEO = ["appli-meteo-etiquettes", "appli-meteo-zones"];

export function donneesVides(): DonneesCarte {
  const vides = Object.values(SOURCES).map((id) => [id, collection()] as const);
  return Object.fromEntries(vides) as DonneesCarte;
}

const ROND = { "line-cap": "round", "line-join": "round" } as const;

/** Couches dans l'ordre d'empilement. Les zones de chaleur passent sous les noms du fond de carte. */
export function couchesAppli(c: Palette): { couche: LayerSpecification; sousLesNoms?: boolean }[] {
  return [
    {
      sousLesNoms: true,
      couche: {
        id: "appli-meteo-zones",
        type: "fill",
        source: SOURCES.meteoZones,
        paint: { "fill-color": ["get", "couleur"], "fill-opacity": ["case", ["get", "chaud"], 0.45, 0.3] },
      },
    },
    {
      sousLesNoms: true,
      couche: {
        id: "appli-meteo-zones-bord",
        type: "line",
        source: SOURCES.meteoZones,
        filter: ["==", ["get", "chaud"], true],
        paint: { "line-color": ["get", "couleur"], "line-width": 3 },
      },
    },
    {
      couche: {
        id: "appli-traces",
        type: "line",
        source: SOURCES.traces,
        layout: ROND,
        paint: { "line-color": ["coalesce", ["get", "couleur"], c.gris], "line-width": 3, "line-opacity": 0.85, "line-dasharray": [2, 2] },
      },
    },
    { couche: { id: "appli-itineraire-lisere", type: "line", source: SOURCES.itineraire, layout: ROND, paint: { "line-color": c.lisere, "line-width": 9 } } },
    { couche: { id: "appli-itineraire", type: "line", source: SOURCES.itineraire, layout: ROND, paint: { "line-color": c.accent, "line-width": 5 } } },
    // Trajet en cours à l'encre (le rouge veut dire danger), sur une doublure lisible sur satellite.
    { couche: { id: "appli-trajet-lisere", type: "line", source: SOURCES.trajet, layout: ROND, paint: { "line-color": c.anneau, "line-width": 7, "line-opacity": 0.9 } } },
    { couche: { id: "appli-trajet", type: "line", source: SOURCES.trajet, layout: ROND, paint: { "line-color": c.encre, "line-width": 3.5 } } },
    {
      couche: {
        id: "appli-trajet-points",
        type: "circle",
        source: SOURCES.trajetPoints,
        paint: { "circle-radius": 6, "circle-color": c.anneau, "circle-stroke-color": c.encre, "circle-stroke-width": 3 },
      },
    },
    { couche: { id: "appli-precision", type: "fill", source: SOURCES.precision, paint: { "fill-color": c.position, "fill-opacity": 0.12 } } },
    { couche: { id: "appli-precision-bord", type: "line", source: SOURCES.precision, paint: { "line-color": c.position, "line-width": 1, "line-opacity": 0.5 } } },
    {
      couche: {
        id: "appli-meteo-etiquettes",
        type: "symbol",
        source: SOURCES.meteoEtiquettes,
        layout: { "text-field": ["get", "texte"], "text-font": POLICE_GRASSE, "text-size": 14, "text-padding": 4 },
        paint: { "text-color": ["get", "encre"], "text-halo-color": ["get", "fond"], "text-halo-width": 3 },
      },
    },
    // Position fixe, sans pulsation : point bleu cerclé, au-dessus de tout.
    {
      couche: {
        id: "appli-position",
        type: "circle",
        source: SOURCES.position,
        paint: { "circle-radius": 8, "circle-color": c.position, "circle-stroke-color": c.bordPosition, "circle-stroke-width": 3 },
      },
    },
  ];
}

/** Première couche de texte du fond de carte : les zones colorées passent dessous pour garder les noms lisibles. */
function premiereCoucheDeNoms(carte: CarteGl): string | undefined {
  return carte.getStyle()?.layers?.find((l) => l.type === "symbol" && !l.id.startsWith("appli-"))?.id;
}

/** Pose sources et couches manquantes, chaque source avec sa dernière donnée connue. */
export function installerCouches(carte: CarteGl, donnees: DonneesCarte, c: Palette): void {
  for (const id of Object.values(SOURCES)) {
    if (!carte.getSource(id)) carte.addSource(id, { type: "geojson", data: donnees[id] });
  }
  const noms = premiereCoucheDeNoms(carte);
  for (const { couche, sousLesNoms } of couchesAppli(c)) {
    if (!carte.getLayer(couche.id)) carte.addLayer(couche, sousLesNoms ? noms : undefined);
  }
}

/** Retient la donnée (pour le prochain changement de style) et l'envoie à la source si elle existe déjà. */
export function mettreAJour(carte: CarteGl | null, donnees: DonneesCarte, id: IdSource, valeur: Collection): void {
  donnees[id] = valeur;
  (carte?.getSource(id) as GeoJSONSource | undefined)?.setData(valeur);
}
