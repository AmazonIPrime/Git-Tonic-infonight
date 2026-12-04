/**
 * Prompts MCP : demandes prêtes à l'emploi que le client propose à l'utilisateur. Le texte n'insère que des valeurs
 * contrôlées et normalisées par src/lib/domain, jamais la saisie brute : un argument ne peut pas y glisser d'instruction.
 */
import { lirePosition } from "@/lib/domain/cockpit";
import { DIFFICULTES, DUREE_MAX_HEURES, lireSortie } from "@/lib/domain/sortie";
import { estObjet } from "./arguments";

type ArgumentPrompt = { name: string; description: string; required: boolean };

type Prompt = {
  name: string;
  title: string;
  description: string;
  arguments: ArgumentPrompt[];
  /** Texte du message, ou null si les arguments sont refusés. */
  texte(args: Record<string, unknown>): string | null;
};

function etapesBilan(heures: number, difficulte: string, position: string): string {
  return [
    `Fais mon bilan avant une sortie de ${heures} h en difficulté « ${difficulte} », avec les outils du site, dans cet ordre :`,
    `1. evaluer_risque_chaleur ${position} : niveau, recommandation et facteurs ;`,
    `2. consulter_meteo ${position} : alertes orage, chaleur, vent des 12 prochaines heures ;`,
    `3. evaluer_paquetage avec heures: ${heures} et difficulte: "${difficulte}" : verdict, problèmes, besoins en eau, vivres et autonomie ;`,
    "4. consulter_alertes_robots : alertes CH2019 ou QrX16 encore ouvertes ;",
    "5. lister_protocoles avec urgentsSeulement: true : protocoles en retard ou à refaire.",
    "Conclus en une ligne par « PARTIR » ou « NE PAS PARTIR », puis la liste courte des actions à faire avant le départ.",
    "Si une donnée manque (pas de relevé, constantes trop anciennes, outil en erreur), dis-le au lieu de supposer.",
    "N'appelle aucun outil qui agit (ajouter_equipement, acquitter_alerte_robot) sans mon accord explicite.",
  ].join("\n");
}

const bilanAvantSortie: Prompt = {
  name: "bilan_avant_sortie",
  title: "Bilan avant une sortie",
  description:
    "Vérifie tout avant de partir : risque de coup de chaleur, météo et alertes, paquetage, alertes robots, " +
    "protocoles en retard ; conclut par partir ou ne pas partir.",
  arguments: [
    { name: "heures", description: `Durée de la sortie en heures (plus de 0, au plus ${DUREE_MAX_HEURES}).`, required: true },
    { name: "difficulte", description: `Difficulté : ${DIFFICULTES.join(", ")}.`, required: true },
    { name: "lat", description: "Latitude de départ (avec lon) ; sinon dernière position du cockpit.", required: false },
    { name: "lon", description: "Longitude de départ (avec lat).", required: false },
  ],
  texte(args) {
    const sortie = lireSortie(typeof args.heures === "string" ? args.heures.trim() : null, args.difficulte);
    if (!sortie) return null;
    const donnee = args.lat !== undefined || args.lon !== undefined;
    const position = donnee ? lirePosition(args.lat, args.lon) : null;
    if (donnee && !position) return null;
    const ou = position ? `avec lat: ${position.lat} et lon: ${position.lon}` : "sans position (celle du cockpit)";
    return etapesBilan(sortie.heures, sortie.difficulte, ou);
  },
};

const PROMPTS: readonly Prompt[] = [bilanAvantSortie];

export function listerPrompts() {
  return PROMPTS.map(({ name, title, description, arguments: args }) => ({ name, title, description, arguments: args }));
}

/** Résultat de prompts/get, ou le message d'erreur à renvoyer au client. */
export function obtenirPrompt(nom: unknown, args: unknown): { resultat: Record<string, unknown> } | { erreur: string } {
  const prompt = PROMPTS.find((p) => p.name === nom);
  if (!prompt) return { erreur: "Prompt inconnu." };
  const texte = estObjet(args) ? prompt.texte(args) : null;
  if (texte === null) {
    return { erreur: `Arguments refusés : heures de 0 à ${DUREE_MAX_HEURES}, difficulte parmi ${DIFFICULTES.join(", ")}, lat et lon ensemble.` };
  }
  return {
    resultat: { description: prompt.description, messages: [{ role: "user", content: { type: "text", text: texte } }] },
  };
}
