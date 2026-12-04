/** Outils MCP du chantier C3 (protocoles et tâches) : lecture seule, calculs de src/lib/domain/protocoles. */
import { listerProtocoles } from "@/lib/data/protocoles";
import { estUrgent, libelleEcheance, libellePeriodicite, trierParEcheance } from "@/lib/domain/protocoles";
import { schema } from "./arguments";
import { AVERTISSEMENT, LECTURE, nettoyer, type Outil } from "./commun";

const listerProtocolesOutil: Outil = {
  name: "lister_protocoles",
  title: "Lister les protocoles et leurs échéances",
  description:
    "Liste les protocoles et tâches enregistrés sur le site (page Protocoles), du plus urgent au moins urgent : " +
    "en retard ou à refaire d'abord, puis à faire aujourd'hui, jamais faits, à venir, terminés. Lecture seule.",
  inputSchema: schema({
    urgentsSeulement: {
      type: "boolean",
      description: "true pour ne garder que les protocoles en retard ou à refaire (dernière exécution non conforme).",
    },
  }),
  annotations: LECTURE,
  async executer(args) {
    const maintenant = new Date();
    const tous = trierParEcheance(listerProtocoles(), maintenant).map((p) => ({
      id: p.id,
      nom: nettoyer(p.nom),
      categorie: p.categorie,
      periodicite: libellePeriodicite(p.periodiciteJours),
      nombreEtapes: p.nombreEtapes,
      derniereExecution: p.derniereExecution,
      echeance: p.echeance,
      libelleEcheance: libelleEcheance(p.echeance),
      urgent: estUrgent(p.echeance),
    }));
    const protocoles = args.urgentsSeulement === true ? tous.filter((p) => p.urgent) : tous;
    return {
      avertissement: AVERTISSEMENT,
      calculeLe: maintenant.toISOString(),
      nombreUrgents: tous.filter((p) => p.urgent).length,
      protocoles,
    };
  },
};

export const OUTILS_PROTOCOLES: readonly Outil[] = [listerProtocolesOutil];
