/**
 * En-têtes de sécurité HTTP appliqués à toutes les réponses du site.
 * Source de vérité unique : importée par next.config.ts (headers()) et testée ici.
 */
export type Entete = { key: string; value: string };

export const ENTETES_SECURITE: Entete[] = [
  // Empêche le navigateur de deviner le type MIME (anti-sniffing).
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Interdit l'affichage du site dans une iframe (anti-clickjacking), ancien en-tête.
  { key: "X-Frame-Options", value: "DENY" },
  // Équivalent moderne de l'anti-iframe ; ne restreint que le cadrage, pas les scripts/styles.
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  // Limite les informations de provenance envoyées aux autres origines.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
];
