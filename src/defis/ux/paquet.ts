/** Le paquet de cartes : un contrôle physique par carte, construit à partir du paquetage saisi. */
import { evaluerPaquetage, type Difficulte, type Equipement } from "@/lib/domain/sortie";

export type Genre = "alerte" | "presence" | "fonctionnement" | "conservation" | "batterie" | "connectique";
export type Sortie = { heures: number; difficulte: Difficulte };

export type Carte = {
  /** Identifie le même contrôle d'une nuit à l'autre : c'est le « bras » du bandit. */
  cle: string;
  genre: Genre;
  titre: string;
  consigne: string;
  /** Problèmes déjà calculés par le domaine « sortie » et liés à cette carte. */
  signalements: string[];
};

type Controle = {
  genre: Genre;
  libelle: string;
  concerne: (e: Equipement) => boolean;
  consigne: (e: Equipement) => string;
};

const consommable = (e: Equipement) => e.categorie === "eau" || e.categorie === "vivres";
const electrique = (e: Equipement) => e.batterie !== null;
const UNITES: Partial<Record<Equipement["categorie"], string>> = { eau: "L", vivres: "kcal" };

const CONTROLES: readonly Controle[] = [
  {
    genre: "presence",
    libelle: "présence",
    concerne: () => true,
    consigne: (e) => `Prends « ${e.nom} » en main : est-il là, en quantité saisie (${e.quantite} ${UNITES[e.categorie] ?? "unité(s)"}) ?`,
  },
  {
    genre: "fonctionnement",
    libelle: "essai réel",
    concerne: (e) => !consommable(e),
    consigne: (e) => `Essaie « ${e.nom} » pour de vrai : il s'allume, répond et rien n'est cassé ?`,
  },
  {
    genre: "conservation",
    libelle: "état et fermeture",
    concerne: consommable,
    consigne: (e) => `Inspecte « ${e.nom} » : fermé, sans fuite, pas abîmé par la chaleur ou le sable ?`,
  },
  {
    genre: "batterie",
    libelle: "charge de la batterie",
    concerne: electrique,
    consigne: (e) => `Lis la charge de « ${e.nom} » : au moins les ${e.batterie} % saisis ?`,
  },
  {
    genre: "connectique",
    libelle: "câble et chargeur",
    concerne: electrique,
    consigne: (e) => `Branche le câble de « ${e.nom} » : le bon connecteur est là et la charge démarre ?`,
  },
];

function cartesEquipement(e: Equipement, problemes: readonly string[]): Carte[] {
  const signalements = problemes.filter((p) => p.startsWith(`${e.nom} : `));
  return CONTROLES.filter((c) => c.concerne(e)).map((c) => ({
    cle: `${c.genre}:${e.nom.toLocaleLowerCase("fr")}`,
    genre: c.genre,
    titre: `${e.nom} : ${c.libelle}`,
    consigne: c.consigne(e),
    signalements,
  }));
}

/** Une alerte qui ne vise aucun équipement précis (eau, vivres, communication, sécurité). */
function carteAlerte(probleme: string): Carte {
  const [sujet] = probleme.split(" : ");
  const titre = sujet.replace(/\.$/, "");
  return {
    cle: `alerte:${titre.toLocaleLowerCase("fr")}`,
    genre: "alerte",
    titre,
    consigne:
      "Cherche sur place de quoi démentir le calcul (réserve ou matériel non saisi). Manque confirmé : « problème trouvé ».",
    signalements: [probleme],
  };
}

/**
 * Les problèmes viennent d'`evaluerPaquetage` : aucune règle de la sortie n'est recopiée ici.
 * Sans sortie choisie, le paquet ne contient que les contrôles d'équipement.
 */
export function construirePaquet(equipements: readonly Equipement[], sortie: Sortie | null): Carte[] {
  const problemes = sortie ? evaluerPaquetage(equipements, sortie.heures, sortie.difficulte).problemes : [];
  const cartes = equipements.flatMap((e) => cartesEquipement(e, problemes));
  const rattaches = new Set(cartes.flatMap((c) => c.signalements));
  const alertes = problemes.filter((p) => !rattaches.has(p)).map(carteAlerte);
  // Deux lignes du même nom donnent la même carte : on n'en garde qu'une.
  return [...new Map([...alertes, ...cartes].map((c) => [c.cle, c])).values()];
}
