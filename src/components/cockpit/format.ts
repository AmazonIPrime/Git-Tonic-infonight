/** Textes du cockpit, calculés côté serveur. Une valeur absente n'est jamais formatée : le composant écrit « Indisponible ». */
import { heureCourte, type MeteoRecue } from "@/lib/domain/cockpit";
import { dateLisible } from "@/lib/domain/sante";

const NOMBRE = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

/** Nombre à la française, une décimale au plus : « 4,5 », « 38 ». */
export const nombre = (n: number): string => NOMBRE.format(n);

/** Valeur ou null (donnée absente de la source) : le nombre formaté, sinon null pour « Indisponible ». */
export const nombreOuNull = (n: number | null | undefined): string | null => (typeof n === "number" ? nombre(n) : null);

/** Heure d'un horodatage local Open-Meteo (AAAA-MM-JJTHH:MM), null s'il manque. */
export const heureOuNull = (h: string | null | undefined): string | null => (h ? heureCourte(h) : null);

/** Visibilité en km au-delà d'un kilomètre, en mètres en deçà. */
export function visibilite(metres: number | null | undefined): { valeur: string; unite: string } | null {
  if (typeof metres !== "number") return null;
  return metres >= 1000 ? { valeur: nombre(metres / 1000), unite: "km" } : { valeur: nombre(metres), unite: "m" };
}

/** D'où vient la météo affichée, et à quelle heure : le direct est daté en heure locale du lieu, le secours en UTC. */
export function sourceMeteo(meteo: MeteoRecue | null): string {
  if (!meteo) return "Source : Open-Meteo, aucune donnée reçue.";
  if (!meteo.enDirect) return `Source : météo de secours (Open-Meteo), dernière donnée reçue le ${dateLisible(meteo.recu)}.`;
  return `Source : Open-Meteo, relevé de ${heureCourte(meteo.releve.actuel.heure)} (heure locale du lieu).`;
}
