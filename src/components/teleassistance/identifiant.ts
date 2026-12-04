/**
 * Identifiant d'un battement ou d'un événement (dédoublonnage côté serveur, [A-Za-z0-9-], 8 à 64 caractères).
 * crypto.randomUUID n'existe qu'en contexte sécurisé (HTTPS) : ailleurs, 16 octets de crypto.getRandomValues en hexadécimal.
 */
export function nouvelId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const octets = crypto.getRandomValues(new Uint8Array(16));
  const hex = Array.from(octets, (o) => o.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
