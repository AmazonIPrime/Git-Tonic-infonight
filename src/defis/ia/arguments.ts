/** Contrôle strict des arguments d'un outil à partir du schéma annoncé au client. */

export type Propriete = {
  type: "string" | "number" | "boolean";
  description: string;
  enum?: readonly string[];
};

export type Schema = {
  type: "object";
  properties: Record<string, Propriete>;
  required: string[];
  additionalProperties: false;
};

export function schema(properties: Record<string, Propriete>, required: string[] = []): Schema {
  return { type: "object", properties, required, additionalProperties: false };
}

export function estObjet(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function erreurPropriete(nom: string, valeur: unknown, attendu: Propriete): string | null {
  if (typeof valeur !== attendu.type) return `« ${nom} » doit être de type ${attendu.type}.`;
  if (attendu.enum && !attendu.enum.includes(valeur as string)) {
    return `« ${nom} » doit valoir : ${attendu.enum.join(", ")}.`;
  }
  return null;
}

/** Liste des erreurs (vide si valide). Les bornes numériques restent vérifiées par src/lib/domain. */
export function erreursArguments(args: Record<string, unknown>, { properties, required }: Schema): string[] {
  const manquants = required.filter((nom) => !Object.hasOwn(args, nom)).map((nom) => `« ${nom} » est obligatoire.`);
  const erreurs = Object.entries(args).map(([nom, valeur]) =>
    Object.hasOwn(properties, nom) ? erreurPropriete(nom, valeur, properties[nom]) : `Argument inconnu : « ${nom.slice(0, 40)} ».`,
  );
  return [...manquants, ...erreurs.filter((e) => e !== null)];
}
