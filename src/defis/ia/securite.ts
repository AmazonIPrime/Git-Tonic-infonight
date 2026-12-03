/** Sécurité du serveur MCP : jeton, origine, code de confirmation, limite de débit. */
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const LONGUEUR_MIN_JETON = 16;

/** Jeton attendu, lu à chaque appel ; null s'il est absent ou trop court : tout est alors refusé. */
export function jetonConfigure(): string | null {
  const jeton = process.env.MCP_TOKEN?.trim() ?? "";
  return jeton.length >= LONGUEUR_MIN_JETON ? jeton : null;
}

/** Comparaison à temps constant : les empreintes ont toujours la même longueur. */
export function egalConstant(a: string, b: string): boolean {
  const empreinte = (v: string) => createHash("sha256").update(v).digest();
  return timingSafeEqual(empreinte(a), empreinte(b));
}

export function porteLeJeton(autorisation: string | null, jeton: string): boolean {
  const [schema, valeur, ...reste] = (autorisation ?? "").split(" ");
  return schema.toLowerCase() === "bearer" && reste.length === 0 && egalConstant(valeur ?? "", jeton);
}

/**
 * Protection contre le « DNS rebinding » demandée par la spécification MCP.
 * Sans en-tête Origin (client hors navigateur) : accepté. Avec : seulement les origines de MCP_ORIGINES.
 */
export function origineAcceptee(origine: string | null): boolean {
  if (origine === null) return true;
  const autorisees = (process.env.MCP_ORIGINES ?? "").split(",").map((o) => o.trim());
  return origine !== "" && autorisees.includes(origine);
}

/** Lie une confirmation à l'aperçu exact qui l'a précédée, sans rien garder en mémoire. */
export function codeConfirmation(action: unknown, jeton: string): string {
  return createHmac("sha256", jeton).update(JSON.stringify(action)).digest("hex").slice(0, 16);
}

/** Fenêtre fixe en mémoire : au plus `maximum` passages par période. */
export function creerLimiteur(maximum: number, periodeMs: number, maintenant: () => number = Date.now) {
  let debut = 0;
  let passages = 0;
  return function autoriser(): boolean {
    const instant = maintenant();
    if (instant - debut >= periodeMs) {
      debut = instant;
      passages = 0;
    }
    passages += 1;
    return passages <= maximum;
  };
}
