/**
 * Défi « IA qu'à demander » : serveur MCP branché sur l'appli.
 * Les tools appellent la logique de src/lib/domain (jamais une copie).
 * Point d'entrée HTTP prévu : src/app/api/mcp/route.ts (à créer par le propriétaire du défi).
 */
export const outilsMcpPrevus = [
  "lister_equipements",
  "evaluer_paquetage",
  "signaler_equipement",
] as const;
