/**
 * Contrôle du paquetage avant une sortie extravéhiculaire.
 * Logique pure, sans accès aux données : c'est ici que l'appli, les défis
 * (Data Detective, MCP, casino) et les tests viennent chercher la vérité.
 */

export type Categorie = "communication" | "securite" | "eau" | "vivres" | "technique";

export interface Equipement {
  id: string;
  nom: string;
  categorie: Categorie;
  obligatoire: boolean;
  present: boolean;
  operationnel: boolean;
  /** Charge de la batterie en %, absent si l'objet n'a pas de batterie. */
  charge?: number;
  /** Autonomie à pleine charge, en heures. */
  autonomieHeures?: number;
}

export interface Sortie {
  dureeHeures: number;
}

export interface Verdict {
  pret: boolean;
  manquants: Equipement[];
  horsService: Equipement[];
  aCharger: Equipement[];
  /** Nombre d'équipements obligatoires prêts sur le total obligatoire. */
  obligatoiresPrets: number;
  obligatoiresTotal: number;
}

/** Autonomie restante en heures, ou undefined si l'objet n'a pas de batterie. */
export function autonomieRestante(e: Equipement): number | undefined {
  if (e.charge === undefined || e.autonomieHeures === undefined) return undefined;
  const charge = Math.min(100, Math.max(0, e.charge));
  return (e.autonomieHeures * charge) / 100;
}

function tientLaSortie(e: Equipement, sortie: Sortie): boolean {
  const restante = autonomieRestante(e);
  return restante === undefined || restante >= sortie.dureeHeures;
}

export function evaluerPaquetage(equipements: readonly Equipement[], sortie: Sortie): Verdict {
  if (!Number.isFinite(sortie.dureeHeures) || sortie.dureeHeures <= 0) {
    throw new RangeError("La durée de sortie doit être strictement positive.");
  }
  const manquants = equipements.filter((e) => e.obligatoire && !e.present);
  const horsService = equipements.filter((e) => e.present && !e.operationnel);
  const aCharger = equipements.filter(
    (e) => e.present && e.operationnel && !tientLaSortie(e, sortie),
  );
  const obligatoires = equipements.filter((e) => e.obligatoire);
  const obligatoiresPrets = obligatoires.filter(
    (e) => e.present && e.operationnel && tientLaSortie(e, sortie),
  ).length;

  return {
    pret: manquants.length === 0 && horsService.length === 0 && aCharger.length === 0,
    manquants,
    horsService,
    aCharger,
    obligatoiresPrets,
    obligatoiresTotal: obligatoires.length,
  };
}
