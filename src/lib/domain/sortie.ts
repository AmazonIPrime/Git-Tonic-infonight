/** Chantier C4 : le paquetage permet-il la sortie ? Fonctions pures, source de vérité. */

export const CATEGORIES = ["communication", "securite", "eau", "vivres", "technique"] as const;
export type Categorie = (typeof CATEGORIES)[number];

export const DIFFICULTES = ["facile", "moderee", "difficile"] as const;
export type Difficulte = (typeof DIFFICULTES)[number];

/** Les valeurs ci-dessus sont enregistrées et passées dans l'adresse ; ces libellés sont ce qu'on lit. */
export const LIBELLE_CATEGORIE: Record<Categorie, string> = {
  communication: "communication",
  securite: "sécurité",
  eau: "eau",
  vivres: "vivres",
  technique: "technique",
};
export const LIBELLE_DIFFICULTE: Record<Difficulte, string> = { facile: "facile", moderee: "modérée", difficile: "difficile" };

export type Equipement = {
  nom: string;
  categorie: Categorie;
  /** Litres pour l'eau, kilocalories pour les vivres, nombre d'unités sinon. */
  quantite: number;
  operationnel: boolean;
  /** Charge actuelle en %, null si l'équipement n'a pas de batterie. */
  batterie: number | null;
  /** Autonomie à pleine charge en heures, null si l'équipement n'a pas de batterie. */
  autonomie: number | null;
};

/** Règle de calcul de l'équipe pour le désert, à ajuster ici seulement. */
export const BESOINS_PAR_HEURE: Record<Difficulte, { eauLitres: number; vivresKcal: number }> = {
  facile: { eauLitres: 0.5, vivresKcal: 150 },
  moderee: { eauLitres: 0.75, vivresKcal: 250 },
  difficile: { eauLitres: 1, vivresKcal: 350 },
};
export const MARGE_SECURITE = 1.25;
export const DUREE_MAX_HEURES = 72;
/** Au-delà, c'est une faute de frappe : la ligne masquerait un manque réel. */
export const QUANTITE_MAX: Record<Categorie, number> = {
  communication: 100,
  securite: 100,
  eau: 1000,
  vivres: 200_000,
  technique: 1000,
};

export function calculerBesoins(heures: number, difficulte: Difficulte) {
  const parHeure = BESOINS_PAR_HEURE[difficulte];
  return {
    eauLitres: Math.ceil(parHeure.eauLitres * heures * MARGE_SECURITE * 10) / 10,
    vivresKcal: Math.ceil(parHeure.vivresKcal * heures * MARGE_SECURITE),
    autonomieHeures: heures * MARGE_SECURITE,
  };
}

/** Somme des quantités opérationnelles d'une catégorie. */
export function total(equipements: readonly Equipement[], categorie: Categorie): number {
  const somme = equipements
    .filter((e) => e.categorie === categorie && e.operationnel)
    .reduce((cumul, e) => cumul + e.quantite, 0);
  // Sans cet arrondi, 0,1 + 0,7 donne 0,7999999999999999.
  return Math.round(somme * 1000) / 1000;
}

export function autonomieRestante(e: Equipement): number | null {
  if (e.batterie === null || e.autonomie === null) return null;
  return (e.batterie / 100) * e.autonomie;
}

export function evaluerPaquetage(equipements: readonly Equipement[], heures: number, difficulte: Difficulte) {
  const besoins = calculerBesoins(heures, difficulte);
  const problemes: string[] = [];
  const eau = total(equipements, "eau");
  const vivres = total(equipements, "vivres");
  if (eau < besoins.eauLitres) problemes.push(`Eau insuffisante : ${eau} L pour ${besoins.eauLitres} L nécessaires.`);
  if (vivres < besoins.vivresKcal) {
    problemes.push(`Vivres insuffisants : ${vivres} kcal pour ${besoins.vivresKcal} kcal nécessaires.`);
  }
  if (total(equipements, "communication") === 0) problemes.push("Aucun moyen de communication opérationnel.");
  if (total(equipements, "securite") === 0) problemes.push("Aucun équipement de sécurité opérationnel.");
  for (const e of equipements) {
    if (!e.operationnel) problemes.push(`${e.nom} : non opérationnel.`);
    const reste = autonomieRestante(e);
    if (reste !== null && reste < besoins.autonomieHeures) {
      problemes.push(`${e.nom} : batterie pour ${reste.toFixed(1)} h, il en faut ${besoins.autonomieHeures} h.`);
    }
  }
  return { pret: problemes.length === 0, problemes, besoins };
}

export function lireSortie(heures: unknown, difficulte: unknown) {
  const h = Number(heures);
  const d = DIFFICULTES.find((x) => x === difficulte);
  if (!d || !Number.isFinite(h) || h <= 0 || h > DUREE_MAX_HEURES) return null;
  return { heures: h, difficulte: d };
}

function texte(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

function nombre(v: unknown): number | null {
  const t = texte(v);
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : Number.NaN;
}

function batterieValide(batterie: number | null, autonomie: number | null): boolean {
  if (batterie === null || autonomie === null) return batterie === autonomie;
  return batterie >= 0 && batterie <= 100 && autonomie > 0;
}

/** Valide une saisie de formulaire ; null si elle est incomplète ou incohérente. */
export function validerEquipement(saisie: Record<string, unknown>): Equipement | null {
  const nom = texte(saisie.nom);
  const categorie = CATEGORIES.find((c) => c === saisie.categorie);
  const quantite = nombre(saisie.quantite);
  const batterie = nombre(saisie.batterie);
  const autonomie = nombre(saisie.autonomie);
  if (!nom || nom.length > 80 || !categorie) return null;
  if (quantite === null || !Number.isFinite(quantite) || quantite <= 0 || quantite > QUANTITE_MAX[categorie]) return null;
  if (!batterieValide(batterie, autonomie)) return null;
  return { nom, categorie, quantite, operationnel: saisie.operationnel === "on", batterie, autonomie };
}
