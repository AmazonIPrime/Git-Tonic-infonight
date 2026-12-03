/**
 * Outil MCP du risque de coup de chaleur (chantier C2) : même calcul que la page Santé, sur les conditions
 * réelles Open-Meteo et les dernières constantes saisies par l'explorateur.
 */
import { listerConstantes, obtenirConditions } from "@/lib/data/sante";
import { lirePosition } from "@/lib/domain/cockpit";
import { constantesValides, evaluerRisque, jourDuDepart, remarquesReleve } from "@/lib/domain/sante";
import { schema } from "./arguments";
import { ErreurOutil, type Outil } from "./commun";

const risqueOutil: Outil = {
  name: "evaluer_risque_chaleur",
  title: "Évaluer le risque de coup de chaleur",
  description:
    "Risque de coup de chaleur pour une sortie aujourd'hui (faible, modéré, élevé, critique, ou null si les données " +
    "manquent) et recommandation « reporter le départ », avec la règle de calcul : facteurs, points, données manquantes. " +
    "Croise les conditions réelles du jour (Open-Meteo) et les dernières constantes saisies (moins de 12 h). " +
    "Sans lat/lon : dernière position du cockpit. Un relevé reçu en direct devient le dernier relevé connu de la page Santé.",
  inputSchema: schema({
    lat: { type: "number", description: "Latitude en degrés, de -90 à 90 (avec lon)." },
    lon: { type: "number", description: "Longitude en degrés, de -180 à 180 (avec lat)." },
  }),
  annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
  async executer(args) {
    const donnee = args.lat !== undefined || args.lon !== undefined;
    const position = donnee ? lirePosition(String(args.lat), String(args.lon)) : null;
    if (donnee && !position) {
      throw new ErreurOutil("Position refusée : lat et lon ensemble, latitude de -90 à 90, longitude de -180 à 180.");
    }
    const meteo = await obtenirConditions(position);
    const maintenant = new Date();
    const jour = meteo ? jourDuDepart(meteo.conditions, maintenant) : null;
    const constantes = constantesValides(listerConstantes(1)[0], maintenant);
    const risque = evaluerRisque(jour, constantes, meteo ? remarquesReleve(meteo, maintenant) : []);
    return {
      risque,
      jour,
      releve: meteo && { position: meteo.position, recu: meteo.recu, enDirect: meteo.enDirect },
      constantes: constantes && { saisie: constantes.saisie, frequenceCardiaque: constantes.frequenceCardiaque, eauLitres: constantes.eauLitres },
    };
  },
};

export const OUTILS_SANTE: readonly Outil[] = [risqueOutil];
