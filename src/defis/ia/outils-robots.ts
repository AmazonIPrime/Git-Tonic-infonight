/**
 * Outils MCP des alertes robots (CH2019, QrX16) du chantier C2. Les alertes viennent de ce que l'explorateur
 * a saisi sur la page Santé : aucune donnée de robot n'est inventée ici.
 */
import { acquitterAlerte, alertesRobotsActives } from "@/lib/data/sante-robots";
import { lireIdentifiant } from "@/lib/domain/sante-robots";
import { schema } from "./arguments";
import { AVERTISSEMENT, ErreurOutil, LECTURE, nettoyer, type Outil } from "./commun";
import { codeConfirmation, confirmationValide } from "./securite";

const INTROUVABLE = "Aucune alerte robot active avec cet id (déjà traitée ou inconnue) : voir consulter_alertes_robots.";

function alertesAffichables() {
  return alertesRobotsActives().map((a) => ({ ...a, titre: nettoyer(a.titre) }));
}

const consulterOutil: Outil = {
  name: "consulter_alertes_robots",
  title: "Consulter les alertes des robots",
  description:
    "Alertes non traitées des robots CH2019 (serpent, intrusion autour du camp) et QrX16 (mule 4x4 : batterie, panne, " +
    "retour au camp), la plus grave d'abord, telles que l'explorateur les a signalées sur la page Santé. Lecture seule.",
  inputSchema: schema({}),
  annotations: LECTURE,
  async executer() {
    const alertes = alertesAffichables();
    return { avertissement: AVERTISSEMENT, nombreRouges: alertes.filter((a) => a.rouge).length, alertes };
  },
};

const acquitterOutil: Outil = {
  name: "acquitter_alerte_robot",
  title: "Acquitter une alerte robot",
  description:
    "ACTION : marque une alerte robot comme traitée ; elle quitte la liste des alertes actives du site. En deux temps : " +
    "un premier appel sans « confirmer » renvoie l'alerte visée et un codeConfirmation sans rien écrire ; après accord " +
    "explicite de l'utilisateur, rappeler avec le même id, confirmer: true et ce codeConfirmation, dans les 5 minutes.",
  inputSchema: schema(
    {
      id: { type: "number", description: "Identifiant de l'alerte, donné par consulter_alertes_robots." },
      confirmer: { type: "boolean", description: "true seulement après aperçu et accord de l'utilisateur." },
      codeConfirmation: { type: "string", description: "Code renvoyé par l'aperçu." },
    },
    ["id"],
  ),
  annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
  async executer(args, { jeton }) {
    const id = lireIdentifiant(String(args.id));
    if (id === null) throw new ErreurOutil(INTROUVABLE);
    const action = { acquitter: id };
    if (args.confirmer !== true) {
      const alerte = alertesAffichables().find((a) => a.id === id);
      if (!alerte) throw new ErreurOutil(INTROUVABLE);
      return {
        acquittee: false,
        avertissement: AVERTISSEMENT,
        alerte,
        codeConfirmation: codeConfirmation(action, jeton),
        validite: "5 minutes au moins",
        suite: "Demander l'accord de l'utilisateur avant de confirmer : l'alerte ne sera plus affichée.",
      };
    }
    if (!confirmationValide(args.codeConfirmation, action, jeton)) {
      throw new ErreurOutil("Confirmation refusée : codeConfirmation absent, différent de l'aperçu ou expiré. Refaire un aperçu.");
    }
    // Déjà traitée entre l'aperçu et la confirmation (sur le site ou par un autre client) : rien n'est écrit.
    if (!acquitterAlerte(id, new Date().toISOString())) throw new ErreurOutil(INTROUVABLE);
    return { acquittee: true, id };
  },
};

export const OUTILS_ROBOTS: readonly Outil[] = [consulterOutil, acquitterOutil];
