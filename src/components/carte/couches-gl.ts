/**
 * Sources et couches GL de l'appli, posées sur le fond de carte. Installées à chaque chargement de style
 * (premier affichage, bascule clair/sombre, satellite) avec les dernières données ; ensuite, seules les
 * données changent (setData), jamais les couches. Tout est dans la carte GL : les formes suivent le geste
 * sans décalage, aucun calque DOM superposé.
 */
import type { FilterSpecification, GeoJSONSource, LayerSpecification, Map as CarteGl } from "maplibre-gl";
import { collection, type Collection } from "./geojson";
import { POLICE_GRASSE, type Palette } from "./style";

export const SOURCES = {
  meteoZonesA: "appli-meteo-zones-a",
  meteoZonesB: "appli-meteo-zones-b",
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

/** Masque d'eau de l'appli : copie de la couche d'eau du fond, posée AU-DESSUS des zones de chaleur (la côte les découpe). */
export const COUCHE_EAU = "appli-eau";

/** Deux jeux de zones : le nouveau s'affiche en fondu pendant que l'ancien s'efface (jamais de carte vide). */
export type Tampon = "a" | "b";
export type EtatZones = { actif: Tampon; opacite: number; fonduMs: number };
export const SOURCE_ZONES: Record<Tampon, IdSource> = { a: SOURCES.meteoZonesA, b: SOURCES.meteoZonesB };
const couchesZones = (t: Tampon) => [`appli-meteo-zones-${t}`, `appli-meteo-zones-${t}-bord`] as const;

export function donneesVides(): DonneesCarte {
  const vides = Object.values(SOURCES).map((id) => [id, collection()] as const);
  return Object.fromEntries(vides) as DonneesCarte;
}

const ROND = { "line-cap": "round", "line-join": "round" } as const;

/** Formes d'un jeu de zones : remplissage doux (alpha porté par la couleur) et contour fin plus foncé. */
function zones(t: Tampon, etat: EtatZones): LayerSpecification[] {
  const opacite = etat.actif === t ? etat.opacite : 0;
  const transition = { duration: etat.fonduMs, delay: 0 };
  const [remplissage, bord] = couchesZones(t);
  return [
    {
      id: remplissage,
      type: "fill",
      source: SOURCE_ZONES[t],
      paint: { "fill-color": ["get", "couleur"], "fill-opacity": opacite, "fill-opacity-transition": transition, "fill-antialias": false },
    },
    {
      id: bord,
      type: "line",
      source: SOURCE_ZONES[t],
      layout: ROND,
      paint: { "line-color": ["get", "bord"], "line-width": 1, "line-opacity": opacite, "line-opacity-transition": transition },
    },
  ];
}

/** Couches dans l'ordre d'empilement. Les zones de chaleur passent sous les noms du fond de carte. */
export function couchesAppli(c: Palette, etat: EtatZones): { couche: LayerSpecification; sousLesNoms?: boolean }[] {
  return [
    ...zones("a", etat).map((couche) => ({ couche, sousLesNoms: true })),
    ...zones("b", etat).map((couche) => ({ couche, sousLesNoms: true })),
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
      // Étiquettes météo : texte nu avec halo (pas de pastille), collisions actives, les plus importantes d'abord
      // (symbol-sort-key croissant = placé en premier, d'où l'ordre négatif porté par chaque point).
      couche: {
        id: "appli-meteo-etiquettes",
        type: "symbol",
        source: SOURCES.meteoEtiquettes,
        layout: {
          "text-field": ["get", "texte"],
          "text-font": POLICE_GRASSE,
          "text-size": 13,
          "text-padding": 8,
          "text-allow-overlap": false,
          "text-ignore-placement": false,
          "symbol-sort-key": ["get", "ordre"],
        },
        paint: {
          "text-color": ["match", ["get", "ton"], 2, c.etiquettes[2], 1, c.etiquettes[1], c.etiquettes[0]],
          "text-halo-color": c.halo,
          "text-halo-width": 1.75,
          "text-halo-blur": 0.5,
        },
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

type CoucheStyle = LayerSpecification & { "source-layer"?: string; filter?: FilterSpecification };

/** Première couche de texte du fond de carte : les zones colorées passent dessous pour garder les noms lisibles. */
function premiereCoucheDeNoms(couches: readonly LayerSpecification[]): string | undefined {
  return couches.find((l) => l.type === "symbol" && !l.id.startsWith("appli-"))?.id;
}

/**
 * Copie de la couche d'eau du fond (même source, même filtre, même peinture), à poser juste au-dessus des zones :
 * la mer et les lacs recouvrent les formes, quel que soit l'ordre des couches du fond (dans « liberty », le sable
 * est au-dessus de l'eau : poser les zones sous l'eau les cacherait sous le désert). null si le fond n'a pas d'eau.
 */
export function masqueEau(couches: readonly LayerSpecification[]): LayerSpecification | null {
  const eau = couches.find((l): l is CoucheStyle & { type: "fill" } => l.type === "fill" && (l as CoucheStyle)["source-layer"] === "water" && !l.id.startsWith("appli-"));
  if (!eau) return null;
  const copie: LayerSpecification = { id: COUCHE_EAU, type: "fill", source: eau.source, "source-layer": "water", paint: eau.paint ?? {} };
  return eau.filter ? { ...copie, filter: eau.filter } : copie;
}

/** Pose sources et couches manquantes, chaque source avec sa dernière donnée connue. */
export function installerCouches(carte: CarteGl, donnees: DonneesCarte, c: Palette, etat: EtatZones): void {
  for (const id of Object.values(SOURCES)) {
    if (!carte.getSource(id)) carte.addSource(id, { type: "geojson", data: donnees[id] });
  }
  const fond = carte.getStyle()?.layers ?? [];
  const noms = premiereCoucheDeNoms(fond);
  const eau = masqueEau(fond);
  for (const { couche, sousLesNoms } of couchesAppli(c, etat)) {
    if (!carte.getLayer(couche.id)) carte.addLayer(couche, sousLesNoms ? noms : undefined);
    // Le masque d'eau vient juste après le dernier jeu de zones.
    if (couche.id === couchesZones("b")[1] && eau && !carte.getLayer(COUCHE_EAU)) carte.addLayer(eau, noms);
  }
}

/** Retient la donnée (pour le prochain changement de style) et l'envoie à la source si elle existe déjà. */
export function mettreAJour(carte: CarteGl | null, donnees: DonneesCarte, id: IdSource, valeur: Collection): void {
  donnees[id] = valeur;
  (carte?.getSource(id) as GeoJSONSource | undefined)?.setData(valeur);
}

/** Opacité des couches de zones selon le jeu affiché ; la transition (fondu) est réglée avec. */
export function appliquerOpaciteZones(carte: CarteGl | null, etat: EtatZones): void {
  if (!carte) return;
  for (const t of ["a", "b"] as const) {
    const [remplissage, bord] = couchesZones(t);
    const opacite = etat.actif === t ? etat.opacite : 0;
    const transition = { duration: etat.fonduMs, delay: 0 };
    if (carte.getLayer(remplissage)) {
      carte.setPaintProperty(remplissage, "fill-opacity-transition", transition);
      carte.setPaintProperty(remplissage, "fill-opacity", opacite);
    }
    if (carte.getLayer(bord)) {
      carte.setPaintProperty(bord, "line-opacity-transition", transition);
      carte.setPaintProperty(bord, "line-opacity", opacite);
    }
  }
}

/**
 * Nouvelles zones : écrites dans le jeu masqué, puis fondu croisé (le nouveau apparaît, l'ancien s'efface).
 * Renvoie l'état à retenir.
 */
export function remplacerZones(carte: CarteGl | null, donnees: DonneesCarte, etat: EtatZones, valeur: Collection): EtatZones {
  const suivant: EtatZones = { ...etat, actif: etat.actif === "a" ? "b" : "a" };
  mettreAJour(carte, donnees, SOURCE_ZONES[suivant.actif], valeur);
  appliquerOpaciteZones(carte, suivant);
  return suivant;
}
