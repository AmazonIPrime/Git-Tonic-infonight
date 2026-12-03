/**
 * Défi « All in sur l'expérience utilisateur » (mécanique casino + IA).
 * Point d'accroche placé par le pôle Cœur dans les pages de l'appli.
 * Règles du défi : intégré au projet, utile, aucun argent réel,
 * hasard via crypto.getRandomValues (jamais Math.random, signalé par SonarCloud).
 */
export interface SlotCasinoProps {
  /** Page ou moment de l'appli où le slot est rendu. */
  contexte: "cockpit" | "sortie";
}

export function SlotCasino(_props: SlotCasinoProps) {
  return null;
}
