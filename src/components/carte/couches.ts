/** Fonds de carte et habillage des couches météo (textes, couleurs). Sans Leaflet : testable seul. */
import {
  categorieUv,
  CATEGORIES_UV,
  directionCardinale,
  forceBeaufort,
  niveauChaleur,
  niveauVent,
  NIVEAUX_CHALEUR,
  type PointMeteo,
} from "@/lib/domain/meteo-carte";

export type Fond = "plan" | "satellite" | "relief";

export const FONDS: Record<Fond, { nom: string; url: string; attribution: string; maxNativeZoom: number }> = {
  plan: {
    nom: "Plan",
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">contributeurs OpenStreetMap</a>',
    maxNativeZoom: 19,
  },
  satellite: {
    nom: "Satellite",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "Imagerie &copy; Esri, Maxar, Earthstar Geographics et la communauté des utilisateurs SIG",
    maxNativeZoom: 18,
  },
  relief: {
    nom: "Relief",
    url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
    attribution:
      'Données &copy; <a href="https://www.openstreetmap.org/copyright">contributeurs OpenStreetMap</a>, SRTM ; style &copy; <a href="https://opentopomap.org">OpenTopoMap</a> (CC-BY-SA)',
    maxNativeZoom: 17,
  },
};

export type Couche = "temperature" | "ressenti" | "vent" | "humidite" | "uv" | "precipitation" | "aucune";

export const COUCHES: { id: Couche; nom: string }[] = [
  { id: "temperature", nom: "Température" },
  { id: "ressenti", nom: "Ressenti" },
  { id: "vent", nom: "Vent" },
  { id: "humidite", nom: "Humidité" },
  { id: "uv", nom: "UV" },
  { id: "precipitation", nom: "Pluie" },
  { id: "aucune", nom: "Aucune" },
];

/** Couleurs des niveaux de chaleur (normal à danger extrême), avec un texte lisible dessus. */
export const COULEURS_CHALEUR = ["#FFFDF8", "#EFC75E", "#E3924A", "#B4442C", "#6B2415"];
/** Couleurs conventionnelles de l'indice UV (OMS). */
const COULEURS_UV = ["#4eb400", "#f7e400", "#f85900", "#d8001d", "#6b49c8"];
const COULEURS_VENT = ["#FFFDF8", "#E3924A", "#B4442C"];
/** Fonds qui portent un texte blanc ; le texte est encre sur les autres (vert et orange UV compris, où le blanc tombait à 2,67 et 3,27). */
const SOMBRES = new Set(["#B4442C", "#6B2415", "#d8001d", "#6b49c8"]);

export type Etiquette = { texte: string; fond: string; texteClair: boolean; rotation?: number };

const entier = (v: number) => Math.round(v).toString();

function etiquetteBrute(p: PointMeteo, couche: Exclude<Couche, "aucune">): Omit<Etiquette, "texteClair"> {
  switch (couche) {
    case "temperature":
      return { texte: `${entier(p.temperature)}°`, fond: COULEURS_CHALEUR[niveauChaleur(p)] };
    case "ressenti":
      return { texte: `${entier(p.ressenti)}°`, fond: COULEURS_CHALEUR[niveauChaleur(p)] };
    case "vent":
      // La direction donnée est celle d'où vient le vent : la flèche pointe là où il souffle.
      return { texte: `${entier(p.vent)} km/h`, fond: COULEURS_VENT[niveauVent(p.vent)], rotation: (p.direction + 180) % 360 };
    case "humidite":
      return { texte: `${entier(p.humidite)} %`, fond: "#FFFDF8" };
    case "uv":
      return { texte: `UV ${entier(p.uv)}`, fond: COULEURS_UV[categorieUv(p.uv)] };
    case "precipitation":
      return { texte: `${p.precipitation.toLocaleString("fr-FR")} mm`, fond: p.precipitation > 0 ? "#D6E4EC" : "#FFFDF8" };
  }
}

/** Texte et couleur de l'étiquette d'une maille pour la couche choisie ; null si aucune couche. */
export function etiquette(p: PointMeteo, couche: Couche): Etiquette | null {
  if (couche === "aucune") return null;
  const e = etiquetteBrute(p, couche);
  return { ...e, texteClair: SOMBRES.has(e.fond) };
}

const heure = (iso: string) => new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

/** Lignes de détail d'une maille, dans l'ordre de lecture pour quelqu'un d'épuisé : le danger d'abord. */
export function detailPoint(p: PointMeteo): { libelle: string; valeur: string }[] {
  const beaufort = forceBeaufort(p.vent);
  return [
    { libelle: "Chaleur", valeur: NIVEAUX_CHALEUR[niveauChaleur(p)] },
    { libelle: "Température", valeur: `${p.temperature.toLocaleString("fr-FR")} °C` },
    { libelle: "Ressenti", valeur: `${p.ressenti.toLocaleString("fr-FR")} °C` },
    { libelle: "Vent", valeur: `${entier(p.vent)} km/h du ${directionCardinale(p.direction)} (force ${beaufort.force}, ${beaufort.nom})` },
    { libelle: "Rafales", valeur: `${entier(p.rafales)} km/h` },
    { libelle: "Humidité", valeur: `${entier(p.humidite)} %` },
    { libelle: "UV", valeur: `${entier(p.uv)} (${CATEGORIES_UV[categorieUv(p.uv)]})` },
    { libelle: "Pluie", valeur: `${p.precipitation.toLocaleString("fr-FR")} mm` },
    { libelle: "Relevé", valeur: heure(p.releveA) },
  ];
}

export { heure as formaterHeure };
