/**
 * Défi « Data Detective » : point d'accroche dans l'appli.
 * Placé par le pôle Cœur à côté d'un résultat affiché (ex. « 5/7 équipements prêts »).
 * Le propriétaire du défi remplace ce composant : sources, règle de calcul,
 * rejeu d'une incohérence, décision de l'utilisateur tracée.
 */
export interface SlotDataDetectiveProps {
  /** Identifiant stable du résultat contrôlé. */
  resultatId: string;
  /** Libellé du résultat tel qu'affiché à l'utilisateur. */
  libelle: string;
}

export function SlotDataDetective(_props: SlotDataDetectiveProps) {
  return null;
}
