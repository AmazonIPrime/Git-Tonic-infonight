/** Contrôle « doublon probable » sur le paquetage saisi. Fonctions pures. */
import { evaluerPaquetage, type Difficulte, type Equipement } from "@/lib/domain/sortie";
import type { EquipementEnregistre } from "@/lib/data/sortie";

export type Anomalie = {
  /** Identifie l'anomalie : change dès qu'une ligne du groupe est ajoutée ou retirée. */
  signature: string;
  /** Toutes les lignes en doublon, de la plus ancienne à la plus récente. */
  lignes: EquipementEnregistre[];
  conservee: EquipementEnregistre;
  retirees: EquipementEnregistre[];
};

/** Nom comparable : sans casse, accents, ponctuation ni espaces superflus. */
export function normaliserNom(nom: string): string {
  return nom
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^\p{Letter}\p{Number}]+/gu, " ")
    .trim();
}

/** Deux lignes de même catégorie et de même nom comparable forment un doublon probable. */
export function detecterDoublons(equipements: readonly EquipementEnregistre[]): Anomalie[] {
  const groupes = new Map<string, EquipementEnregistre[]>();
  for (const e of equipements) {
    const cle = `${e.categorie}/${normaliserNom(e.nom) || e.nom}`;
    const groupe = groupes.get(cle);
    if (groupe) groupe.push(e);
    else groupes.set(cle, [e]);
  }
  return [...groupes.values()]
    .filter((groupe) => groupe.length > 1)
    .map((groupe) => {
      const lignes = groupe.toSorted((a, b) => a.id - b.id);
      // Faute de modification en place, la ligne saisie en dernier est la plus à jour.
      const retirees = lignes.slice(0, -1);
      const conservee = lignes[retirees.length];
      return { signature: lignes.map((l) => l.id).join("-"), lignes, conservee, retirees };
    });
}

const COMPARES = [
  ["quantité", "quantite"],
  ["état", "operationnel"],
  ["batterie", "batterie"],
  ["autonomie", "autonomie"],
] as const;

/** Ce qui diffère entre les lignes d'un doublon : la correction ne garde que les valeurs d'une seule. */
export function ecarts({ lignes, conservee }: Anomalie): string[] {
  return COMPARES.filter(([, champ]) => lignes.some((l) => l[champ] !== conservee[champ])).map(([libelle]) => libelle);
}

export function sansDoublon(equipements: readonly EquipementEnregistre[], anomalie: Anomalie) {
  const retirees = new Set(anomalie.retirees.map((l) => l.id));
  return equipements.filter((e) => !retirees.has(e.id));
}

function lireTotal(problemes: readonly string[], debut: string): number {
  return Number.parseFloat(problemes.find((p) => p.startsWith(debut))?.slice(debut.length) ?? "");
}

/**
 * Totaux eau et vivres tels que le domaine les calcule, sans recopier sa règle :
 * pour une durée infinie, il signale toujours les deux manques, avec le total.
 */
export function totaux(equipements: readonly Equipement[]) {
  const { problemes } = evaluerPaquetage(equipements, Number.POSITIVE_INFINITY, "facile");
  return {
    eauLitres: lireTotal(problemes, "Eau insuffisante : "),
    vivresKcal: lireTotal(problemes, "Vivres insuffisants : "),
  };
}

export type Sortie = { heures: number; difficulte: Difficulte };

/** Résultat affiché par /sortie ; verdict null tant que la sortie n'est pas précisée. */
export function resultat(equipements: readonly Equipement[], sortie: Sortie | null) {
  const evaluation = sortie ? evaluerPaquetage(equipements, sortie.heures, sortie.difficulte) : null;
  return {
    ...totaux(equipements),
    verdict: evaluation ? { pret: evaluation.pret, problemes: evaluation.problemes } : null,
  };
}

export type Resultat = ReturnType<typeof resultat>;

export function rejouer(equipements: readonly EquipementEnregistre[], anomalie: Anomalie, sortie: Sortie | null) {
  return { avant: resultat(equipements, sortie), apres: resultat(sansDoublon(equipements, anomalie), sortie) };
}

export type Rejeu = ReturnType<typeof rejouer>;

export const CHOIX = ["corrigee", "a_verifier"] as const;
export type Choix = (typeof CHOIX)[number];
export const MOTIF_MAX = 300;

/** Valide une décision saisie ; null sans signature, choix connu et motif. */
export function lireDecision(saisie: Record<string, unknown>) {
  const { signature, motif } = saisie;
  const choix = CHOIX.find((c) => c === saisie.choix);
  if (typeof signature !== "string" || !signature || !choix || typeof motif !== "string") return null;
  // Un formulaire envoie les retours à la ligne en deux caractères, le champ n'en compte qu'un.
  const texte = motif.replaceAll("\r\n", "\n").trim();
  if (!texte || texte.length > MOTIF_MAX) return null;
  return { signature, choix, motif: texte };
}

export type Demande = NonNullable<ReturnType<typeof lireDecision>>;
