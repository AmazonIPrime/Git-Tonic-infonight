/** Chantier C3 : protocoles et tâches, leurs exécutions et leurs échéances. Fonctions pures, source de vérité. */

export const CATEGORIES = ["santé", "énergie", "eau", "robots", "camp", "communication", "autre"] as const;
export type Categorie = (typeof CATEGORIES)[number];

export const NOM_MAX = 80;
export const ETAPE_MAX = 120;
export const ETAPES_MAX = 30;
export const PERIODICITE_MAX_JOURS = 365;
export const REMARQUE_MAX = 200;
/** Sépare une étape de son critère de conformité dans le texte saisi : « Mesurer la tension | tension ≥ 12 V ». */
export const SEPARATEUR_CRITERE = "|";

export type Etape = { libelle: string; critere: string | null };

export type Protocole = {
  nom: string;
  categorie: Categorie;
  /** Tous les N jours ; null pour un protocole ponctuel (à faire une fois). */
  periodiciteJours: number | null;
  etapes: Etape[];
};

export type ResultatEtape = { conforme: boolean; remarque: string };

function texte(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

/** Identifiant positif lu dans un formulaire ou une URL ; null sinon. */
export function lireIdentifiant(v: unknown): number | null {
  const id = Number(texte(v));
  return Number.isInteger(id) && id > 0 ? id : null;
}

function lireEtape(ligne: string): Etape {
  const coupure = ligne.indexOf(SEPARATEUR_CRITERE);
  if (coupure < 0) return { libelle: ligne, critere: null };
  const critere = ligne.slice(coupure + 1).trim();
  return { libelle: ligne.slice(0, coupure).trim(), critere: critere || null };
}

/** Une étape par ligne non vide, critère facultatif après le séparateur. */
export function lireEtapes(saisie: string): Etape[] {
  return saisie
    .split("\n")
    .map((ligne) => ligne.trim())
    .filter((ligne) => ligne !== "")
    .map(lireEtape);
}

function etapeValide(e: Etape): boolean {
  return e.libelle !== "" && e.libelle.length <= ETAPE_MAX && (e.critere ?? "").length <= ETAPE_MAX;
}

/** Vide : ponctuel (null) ; sinon un nombre entier de jours ; undefined si la saisie est invalide. */
function lirePeriodicite(v: unknown): number | null | undefined {
  const t = texte(v);
  if (t === "") return null;
  const jours = Number(t);
  return Number.isInteger(jours) && jours > 0 && jours <= PERIODICITE_MAX_JOURS ? jours : undefined;
}

/** Valide une saisie de formulaire ; null si elle est incomplète ou incohérente. */
export function validerProtocole(saisie: Record<string, unknown>): Protocole | null {
  const nom = texte(saisie.nom);
  const categorie = CATEGORIES.find((c) => c === saisie.categorie);
  const periodiciteJours = lirePeriodicite(saisie.periodicite);
  const etapes = lireEtapes(texte(saisie.etapes));
  if (!nom || nom.length > NOM_MAX || !categorie || periodiciteJours === undefined) return null;
  if (etapes.length === 0 || etapes.length > ETAPES_MAX || !etapes.every(etapeValide)) return null;
  return { nom, categorie, periodiciteJours, etapes };
}

/**
 * Lit le résultat de chaque étape d'une exécution (champs `etat-<rang>` et `remarque-<rang>`, rang à partir de 0).
 * null si une étape n'a pas été cochée conforme ou non conforme.
 */
export function validerExecution(saisie: Record<string, unknown>, nombreEtapes: number): ResultatEtape[] | null {
  if (nombreEtapes === 0) return null;
  const resultats: ResultatEtape[] = [];
  for (let rang = 0; rang < nombreEtapes; rang++) {
    const etat = saisie[`etat-${rang}`];
    const remarque = texte(saisie[`remarque-${rang}`]);
    if ((etat !== "conforme" && etat !== "non_conforme") || remarque.length > REMARQUE_MAX) return null;
    resultats.push({ conforme: etat === "conforme", remarque });
  }
  return resultats;
}

/** Une exécution est conforme si toutes ses étapes le sont. */
export function conformiteGlobale(resultats: readonly ResultatEtape[]): boolean {
  return resultats.length > 0 && resultats.every((r) => r.conforme);
}

export function libellePeriodicite(periodiciteJours: number | null): string {
  if (periodiciteJours === null) return "Ponctuel";
  return periodiciteJours === 1 ? "Tous les jours" : `Tous les ${periodiciteJours} jours`;
}
