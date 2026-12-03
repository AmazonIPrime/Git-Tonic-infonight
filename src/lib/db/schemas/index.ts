import { schemaCockpit } from "./cockpit";
import { schemaProtocoles } from "./protocoles";
import { schemaQg } from "./qg";
import { schemaSante } from "./sante";
import { schemaSortie } from "./sortie";
import { schemaTrajet } from "./trajet";

/**
 * Un fichier de schéma par chantier : chacun n'édite QUE le sien, jamais cette liste.
 * Tables en « CREATE TABLE IF NOT EXISTS » (pas de migrations numérotées pour une nuit).
 * Changer une table existante : ajouter un ALTER idempotent dans son fichier, ou prévenir le pôle Cœur.
 */
export const schemas: readonly string[] = [
  schemaCockpit,
  schemaSante,
  schemaProtocoles,
  schemaSortie,
  schemaQg,
  schemaTrajet,
].filter((s) => s.trim() !== "");
