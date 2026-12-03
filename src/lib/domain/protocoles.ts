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
export type ResultatExecution = ResultatEtape & { etapeId: number };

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

/** Raison d'un refus de saisie, avec la limite à respecter, affichée telle quelle à l'explorateur. */
export const ERREURS_SAISIE = {
  nom: `Nom obligatoire, ${NOM_MAX} caractères au plus.`,
  categorie: "Choisis une catégorie de la liste.",
  periodicite: `Périodicité : un nombre entier de jours, de 1 à ${PERIODICITE_MAX_JOURS}, ou vide si le protocole est ponctuel.`,
  etapes: "Au moins une étape, une par ligne.",
  trop_etapes: `${ETAPES_MAX} étapes au plus.`,
  ligne: `Chaque étape et chaque critère : ${ETAPE_MAX} caractères au plus, et l'étape avant le « ${SEPARATEUR_CRITERE} ».`,
} as const;
export type ErreurSaisie = keyof typeof ERREURS_SAISIE;

function erreurEtapes(etapes: readonly Etape[]): ErreurSaisie | null {
  if (etapes.length === 0) return "etapes";
  if (etapes.length > ETAPES_MAX) return "trop_etapes";
  return etapes.every(etapeValide) ? null : "ligne";
}

/** Valide une saisie de formulaire : le protocole, ou la première raison de refus. */
export function validerProtocole(saisie: Record<string, unknown>): { protocole: Protocole } | { erreur: ErreurSaisie } {
  const nom = texte(saisie.nom);
  const categorie = CATEGORIES.find((c) => c === saisie.categorie);
  const periodiciteJours = lirePeriodicite(saisie.periodicite);
  const etapes = lireEtapes(texte(saisie.etapes));
  if (!nom || nom.length > NOM_MAX) return { erreur: "nom" };
  if (!categorie) return { erreur: "categorie" };
  if (periodiciteJours === undefined) return { erreur: "periodicite" };
  const erreur = erreurEtapes(etapes);
  if (erreur) return { erreur };
  return { protocole: { nom, categorie, periodiciteJours, etapes } };
}

/** Texte tel que tapé dans le formulaire d'un protocole : réaffiché tel quel si la saisie est refusée. */
export type ValeursSaisie = { nom: string; categorie: string; periodicite: string; etapes: string };

export const VALEURS_VIDES: ValeursSaisie = { nom: "", categorie: CATEGORIES[0], periodicite: "", etapes: "" };

/** Réponse d'une action de saisie : la raison du refus (null si enregistré) et le texte à réafficher. */
export type EtatSaisie = { erreur: ErreurSaisie | null; valeurs: ValeursSaisie };

/** Reprend les champs envoyés sans les retoucher : l'explorateur retrouve exactement ce qu'il a tapé. */
export function lireValeursSaisie(saisie: Record<string, unknown>): ValeursSaisie {
  const brut = (v: unknown) => (typeof v === "string" ? v : "");
  return { nom: brut(saisie.nom), categorie: brut(saisie.categorie), periodicite: brut(saisie.periodicite), etapes: brut(saisie.etapes) };
}

/** Inverse de lireEtapes : une étape par ligne, critère après le séparateur. */
export function etapesEnTexte(etapes: readonly Etape[]): string {
  return etapes.map((e) => (e.critere ? `${e.libelle} ${SEPARATEUR_CRITERE} ${e.critere}` : e.libelle)).join("\n");
}

/** Valeurs qui pré-remplissent le formulaire de modification d'un protocole enregistré. */
export function valeursDe(p: Protocole): ValeursSaisie {
  return {
    nom: p.nom,
    categorie: p.categorie,
    periodicite: p.periodiciteJours === null ? "" : String(p.periodiciteJours),
    etapes: etapesEnTexte(p.etapes),
  };
}

/** Étape en service d'un protocole ; utilisee : elle a déjà des résultats dans l'historique. */
export type EtapeExistante = Etape & { id: number; utilisee: boolean };

/** Étapes voulues dans l'ordre (id null : à créer), et sort des étapes existantes qui ne sont plus voulues. */
export type PlanEtapes = { etapes: (Etape & { id: number | null })[]; archivees: number[]; supprimees: number[] };

/**
 * Modification des étapes sans toucher à l'historique : une étape enregistrée n'est jamais réécrite.
 * Une étape identique (libellé et critère) est gardée, même déplacée ; une étape nouvelle ou retouchée est créée.
 * Une ancienne étape qui n'est plus voulue est archivée si elle a des résultats (l'historique garde son libellé),
 * supprimée sinon.
 */
export function planifierEtapes(existantes: readonly EtapeExistante[], voulues: readonly Etape[]): PlanEtapes {
  const libres = [...existantes];
  const etapes = voulues.map((e) => {
    const i = libres.findIndex((x) => x.libelle === e.libelle && x.critere === e.critere);
    return { ...e, id: i < 0 ? null : libres.splice(i, 1)[0].id };
  });
  return {
    etapes,
    archivees: libres.filter((x) => x.utilisee).map((x) => x.id),
    supprimees: libres.filter((x) => !x.utilisee).map((x) => x.id),
  };
}

/** Raison d'un refus d'exécution, affichée telle quelle à l'explorateur. */
export const ERREURS_EXECUTION = {
  execution: "Coche « conforme » ou « non conforme » pour chaque étape.",
  protocole_modifie: "Le protocole a été modifié entre-temps, rouvre-le pour l'exécuter.",
} as const;
export type ErreurExecution = keyof typeof ERREURS_EXECUTION;

/** Message d'une erreur d'exécution lue dans l'URL ; null si le code est inconnu. */
export function messageErreurExecution(code: unknown): string | null {
  return typeof code === "string" && Object.hasOwn(ERREURS_EXECUTION, code) ? ERREURS_EXECUTION[code as ErreurExecution] : null;
}

/** Sépare les identifiants des étapes affichées dans le champ caché `etapes` du formulaire d'exécution. */
export const SEPARATEUR_IDS = ",";

/** Liste « 12,13,15 » des étapes affichées ; vide si le champ l'est. Un identifiant illisible donne null. */
function lireIdsEtapes(v: unknown): (number | null)[] {
  const t = texte(v);
  return t === "" ? [] : t.split(SEPARATEUR_IDS).map(lireIdentifiant);
}

/**
 * Lit le résultat de chaque étape d'une exécution : champs `etat-<id>` et `remarque-<id>` par identifiant d'étape.
 * Le champ `etapes` liste les étapes affichées : s'il ne correspond pas exactement (mêmes étapes, même ordre) aux
 * étapes en service, le protocole a changé depuis l'affichage et l'exécution est refusée plutôt que mal rattachée.
 */
export function validerExecution(
  saisie: Record<string, unknown>,
  etapeIds: readonly number[],
): { resultats: ResultatExecution[] } | { erreur: ErreurExecution } {
  const affichees = lireIdsEtapes(saisie.etapes);
  if (affichees.length !== etapeIds.length || affichees.some((id, i) => id !== etapeIds[i])) return { erreur: "protocole_modifie" };
  if (etapeIds.length === 0) return { erreur: "execution" };
  const resultats: ResultatExecution[] = [];
  for (const etapeId of etapeIds) {
    const etat = saisie[`etat-${etapeId}`];
    const remarque = texte(saisie[`remarque-${etapeId}`]);
    if ((etat !== "conforme" && etat !== "non_conforme") || remarque.length > REMARQUE_MAX) return { erreur: "execution" };
    resultats.push({ etapeId, conforme: etat === "conforme", remarque });
  }
  return { resultats };
}

/** Une exécution est conforme si toutes ses étapes le sont. */
export function conformiteGlobale(resultats: readonly ResultatEtape[]): boolean {
  return resultats.length > 0 && resultats.every((r) => r.conforme);
}

export function libellePeriodicite(periodiciteJours: number | null): string {
  if (periodiciteJours === null) return "Ponctuel";
  return periodiciteJours === 1 ? "Tous les jours" : `Tous les ${periodiciteJours} jours`;
}

/** Statuts d'échéance, du plus urgent au moins urgent : c'est l'ordre d'affichage de la liste. */
export const STATUTS = ["en_retard", "a_refaire", "aujourdhui", "jamais_fait", "a_venir", "termine"] as const;
export type Statut = (typeof STATUTS)[number];

export type Echeance =
  | { statut: "jamais_fait" }
  | { statut: "termine" }
  | { statut: "a_refaire" }
  | { statut: "en_retard" | "aujourdhui" | "a_venir"; /** AAAA-MM-JJ */ date: string; /** Négatif en cas de retard. */ jours: number };

const JOUR_MS = 86_400_000;

/** Fuseau de la mission : les journées des échéances et les heures affichées sont celles de l'explorateur. */
export const FUSEAU_MISSION = "Africa/Windhoek";

const HORLOGE_MISSION = new Intl.DateTimeFormat("fr-FR", {
  timeZone: FUSEAU_MISSION,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** Date (AAAA-MM-JJ) et heure (HH:MM) d'un instant, lues dans le fuseau de la mission. */
function heureMission(d: Date): { date: string; heure: string } {
  const parties = HORLOGE_MISSION.formatToParts(d);
  const valeur = (type: Intl.DateTimeFormatPartTypes) => parties.find((p) => p.type === type)?.value ?? "";
  return { date: `${valeur("year")}-${valeur("month")}-${valeur("day")}`, heure: `${valeur("hour")}:${valeur("minute")}` };
}

/** Numéro du jour (depuis l'origine) dans le fuseau de la mission : la base de toutes les échéances. */
function jourMission(d: Date): number {
  return Date.parse(heureMission(d).date) / JOUR_MS;
}

function statutSelon(jours: number): "en_retard" | "aujourdhui" | "a_venir" {
  if (jours < 0) return "en_retard";
  return jours === 0 ? "aujourdhui" : "a_venir";
}

/** Ce qu'il faut savoir d'un protocole pour calculer son échéance. */
export type SuiviProtocole = {
  periodiciteJours: number | null;
  /** Horodatage ISO de création : échéance d'un protocole périodique jamais exécuté. */
  creeLe: string;
  /** Horodatage ISO de la dernière exécution, null si jamais exécuté. */
  derniereExecution: string | null;
  dernierConforme: boolean | null;
};

/** Un protocole ponctuel n'est terminé que si sa dernière exécution est conforme. */
function echeancePonctuelle(p: SuiviProtocole): Echeance {
  if (p.derniereExecution === null) return { statut: "jamais_fait" };
  return p.dernierConforme ? { statut: "termine" } : { statut: "a_refaire" };
}

/**
 * Périodique : dû à la dernière exécution + périodicité ; jamais exécuté, dû le jour de sa création.
 * Le jour dû est comparé au jour de « maintenant », les deux dans le fuseau de la mission (voir FUSEAU_MISSION).
 */
export function calculerEcheance(p: SuiviProtocole, maintenant: Date): Echeance {
  if (p.periodiciteJours === null) return echeancePonctuelle(p);
  const jourDu =
    p.derniereExecution === null
      ? jourMission(new Date(p.creeLe))
      : jourMission(new Date(p.derniereExecution)) + p.periodiciteJours;
  const jours = jourDu - jourMission(maintenant);
  return { statut: statutSelon(jours), date: new Date(jourDu * JOUR_MS).toISOString().slice(0, 10), jours };
}

/** Statuts qui demandent d'agir : signalés en tête de liste. */
export function estUrgent(e: Echeance): boolean {
  return e.statut === "en_retard" || e.statut === "a_refaire";
}

function joursRestants(e: Echeance): number {
  return "jours" in e ? e.jours : 0;
}

/** Ajoute l'échéance à chaque protocole et trie : retards (les plus anciens d'abord) en haut, terminés en bas. */
export function trierParEcheance<T extends SuiviProtocole>(protocoles: readonly T[], maintenant: Date): (T & { echeance: Echeance })[] {
  return protocoles
    .map((p) => ({ ...p, echeance: calculerEcheance(p, maintenant) }))
    .toSorted(
      (a, b) =>
        STATUTS.indexOf(a.echeance.statut) - STATUTS.indexOf(b.echeance.statut) ||
        joursRestants(a.echeance) - joursRestants(b.echeance),
    );
}

function enJours(n: number): string {
  return n > 1 ? `${n} jours` : `${n} jour`;
}

export function libelleEcheance(e: Echeance): string {
  if (e.statut === "jamais_fait") return "Jamais fait";
  if (e.statut === "termine") return "Fait (ponctuel)";
  if (e.statut === "a_refaire") return "À REFAIRE : dernière exécution non conforme";
  if (e.statut === "aujourdhui") return `À faire aujourd'hui (${e.date})`;
  if (e.statut === "en_retard") return `EN RETARD de ${enJours(-e.jours)} (dû le ${e.date})`;
  return `À faire dans ${enJours(e.jours)} (le ${e.date})`;
}

/** Date et heure lisibles, à l'heure de la mission, d'un horodatage ISO enregistré (en temps universel). */
export function formaterDate(iso: string): string {
  const { date, heure } = heureMission(new Date(iso));
  return `${date} ${heure} (heure du Namib)`;
}
