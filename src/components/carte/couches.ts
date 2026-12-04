/** Fonds de carte et habillage des couches météo (textes, couleurs). Sans moteur de carte : testable seul. */
import {
  categorieUv,
  CATEGORIES_UV,
  chaleurRetenue,
  directionCardinale,
  forceBeaufort,
  NIVEAU_POINT_CHAUD,
  niveauChaleur,
  niveauVent,
  NIVEAUX_CHALEUR,
  type PointMeteo,
} from "@/lib/domain/meteo-carte";

export type Fond = "plan" | "satellite";

/** Fonds proposés dans le menu des couches. Le plan suit le thème (clair ou sombre), le satellite reste le même. */
export const FONDS: Record<Fond, { nom: string }> = {
  plan: { nom: "Plan" },
  satellite: { nom: "Satellite" },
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

/** Palier des nuages de chaleur : la couleur vaut à partir de `depuis` (°C de chaleur retenue), jusqu'au palier suivant. */
export type PalierNuage = { depuis: number; couleur: string };

/**
 * Dégradé froid vers chaud des nuages de chaleur, un palier tous les 5 °C de 5 à 45 °C, sur toute la plage réelle :
 * la carte se colore partout, même par temps frais ou la nuit (un palier réservé aux seuils de danger laissait la
 * carte vide sous 27 °C). Couleurs de luminosité moyenne : lisibles sur le plan clair, le plan sombre et le satellite.
 * Les niveaux de danger du NWS restent portés par les étiquettes et le panneau.
 */
export const NUAGES_CHALEUR: readonly PalierNuage[] = [
  { depuis: Number.NEGATIVE_INFINITY, couleur: "#3F6FB5" },
  { depuis: 5, couleur: "#5A98CC" },
  { depuis: 10, couleur: "#6DBBB0" },
  { depuis: 15, couleur: "#9CCF77" },
  { depuis: 20, couleur: "#D6DB5E" },
  { depuis: 25, couleur: "#F3C541" },
  { depuis: 30, couleur: "#F29A38" },
  { depuis: 35, couleur: "#E56A2C" },
  { depuis: 40, couleur: "#C93A29" },
  { depuis: 45, couleur: "#9A1B22" },
];
/** Transparence des nuages : assez pour qu'on voie la carte au travers, assez pour que la couleur se lise. */
export const ALPHA_NUAGES = 0.4;

/** Espace insécable : un nombre et son unité ne sont jamais coupés en fin de ligne (« 31 °C », « 58 km/h »). */
export const INSECABLE = "\u00A0";

/** Ton d'une étiquette : 0 neutre, 1 prudence, 2 danger (couleur du texte, lisible en clair, en sombre et sur satellite). */
export type Ton = 0 | 1 | 2;
export type Etiquette = {
  texte: string;
  ton: Ton;
  /** Plus grand = plus important : gardée en priorité quand les étiquettes se chevauchent. */
  priorite: number;
  /** Cap (degrés) vers lequel souffle le vent. */
  rotation?: number;
};

const entier = (v: number) => Math.round(v).toString();
const decimal = (v: number) => v.toLocaleString("fr-FR", { maximumFractionDigits: 1 });
/** Niveaux de chaleur 0 à 4 ramenés à trois tons : prudence (1 et 2), danger (3 et 4). */
const tonChaleur = (niveau: number): Ton => (niveau >= NIVEAU_POINT_CHAUD ? 2 : Math.min(niveau, 1) as Ton);
/** UV : élevé en prudence, très élevé et extrême en danger (catégories OMS). */
const tonUv = (uv: number): Ton => Math.max(0, Math.min(2, categorieUv(uv) - 1)) as Ton;

function etiquetteBrute(p: PointMeteo, couche: Exclude<Couche, "aucune">): Etiquette | null {
  switch (couche) {
    case "temperature":
      return { texte: `${entier(p.temperature)}°`, ton: tonChaleur(niveauChaleur(p)), priorite: chaleurRetenue(p) };
    case "ressenti":
      return { texte: `${entier(p.ressenti)}°`, ton: tonChaleur(niveauChaleur(p)), priorite: chaleurRetenue(p) };
    case "vent":
      // La direction donnée est celle d'où vient le vent : la flèche pointe là où il souffle.
      return { texte: `${entier(p.vent)}${INSECABLE}km/h`, ton: niveauVent(p.vent) as Ton, priorite: p.vent, rotation: (p.direction + 180) % 360 };
    case "humidite":
      return { texte: `${entier(p.humidite)}${INSECABLE}%`, ton: 0, priorite: p.humidite };
    case "uv":
      // Un UV nul (la nuit) n'apprend rien : pas d'étiquette.
      return Math.round(p.uv) === 0 ? null : { texte: `UV${INSECABLE}${entier(p.uv)}`, ton: tonUv(p.uv), priorite: p.uv };
    case "precipitation":
      return p.precipitation > 0 ? { texte: `${decimal(p.precipitation)}${INSECABLE}mm`, ton: 0, priorite: p.precipitation } : null;
  }
}

/** Texte, ton et priorité de l'étiquette d'une maille pour la couche choisie ; null si rien d'utile à afficher. */
export function etiquette(p: PointMeteo, couche: Couche): Etiquette | null {
  return couche === "aucune" ? null : etiquetteBrute(p, couche);
}

const heure = (iso: string) => new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

/**
 * Lignes de la bulle d'une maille touchée, dans l'ordre de lecture pour quelqu'un d'épuisé : le danger d'abord.
 * Une valeur sans intérêt est dite en clair (« nuit ») ou omise (pluie nulle).
 */
export function detailPoint(p: PointMeteo, nuit = false): { libelle: string; valeur: string }[] {
  const beaufort = forceBeaufort(p.vent);
  const lignes = [
    { libelle: "Chaleur", valeur: NIVEAUX_CHALEUR[niveauChaleur(p)] },
    { libelle: "Température", valeur: `${decimal(p.temperature)}${INSECABLE}°C` },
    { libelle: "Ressenti", valeur: `${decimal(chaleurRetenue(p))}${INSECABLE}°C` },
    { libelle: "Vent", valeur: `${entier(p.vent)}${INSECABLE}km/h du ${directionCardinale(p.direction)}, force ${beaufort.force}` },
    { libelle: "Rafales", valeur: `${entier(p.rafales)}${INSECABLE}km/h` },
    { libelle: "UV", valeur: nuit ? "— nuit" : `${entier(p.uv)} (${CATEGORIES_UV[categorieUv(p.uv)]})` },
  ];
  if (p.precipitation > 0) lignes.push({ libelle: "Pluie", valeur: `${decimal(p.precipitation)}${INSECABLE}mm` });
  lignes.push({ libelle: "Relevé", valeur: heure(p.releveA) });
  return lignes;
}

export { heure as formaterHeure };
