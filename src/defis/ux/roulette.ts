/**
 * Défi UX « All in » — la roulette de l'explorateur (ticket #14).
 *
 * Cœur décisionnel, pur et testé. On ne garde sur la roue que des destinations SÛRES
 * (« la maison gagne toujours = la sécurité gagne toujours »), on en calcule les cotes,
 * puis on en tire une au hasard avec crypto. Les destinations réelles (lieux enregistrés,
 * points d'eau, repères OSM...) sont FOURNIES par l'appelant : rien n'est inventé ici.
 *
 * On réutilise la vraie logique du projet sans la recopier :
 *  - trajet.ts (tronçons et fonction de Tobler) pour la distance, le dénivelé et la durée ;
 *  - sortie.ts (calculerBesoins) pour l'eau nécessaire à l'aller-retour ;
 *  - beta.ts (échantillonnage de Thompson) pour la part d'IA qui apprend des sorties réelles.
 */
import { troncons, type PointTrajet } from "@/lib/domain/trajet";
import { calculerBesoins, type Difficulte } from "@/lib/domain/sortie";
import { aleaCrypto, tirerBeta, type Alea } from "./beta";

export type Destination = { readonly cle: string; readonly nom: string; readonly point: PointTrajet };

/** Sortie passée réellement enregistrée : l'explorateur a-t-il bouclé (fait l'aller-retour) ? */
export type SortiePassee = { readonly cle: string; readonly bouclee: boolean };

export type Audace = "prudente" | "audacieuse";
export type RisqueChaleur = "faible" | "modere" | "eleve";

export type Contraintes = {
  /** Eau encore disponible, en litres (venue de la page Sortie / paquetage). */
  readonly eauRestanteL: number;
  /** Difficulté de la sortie, pour le besoin en eau par heure. */
  readonly difficulte: Difficulte;
  /** Minutes de jour restantes avant la nuit. */
  readonly minutesAvantNuit: number;
  /** Risque de coup de chaleur du moment (page Santé / météo de la carte). */
  readonly risqueChaleur: RisqueChaleur;
  /** Correction de la vitesse de marche (fatigue, sable...) ; 1 par défaut. */
  readonly facteurVitesse?: number;
};

export type Evaluation = {
  /** Aller-retour, en mètres. */
  readonly distanceM: number;
  /** Aller-retour, en minutes. */
  readonly dureeMin: number;
  readonly deniveleMonteeM: number;
  /** Eau nécessaire pour l'aller-retour, en litres. */
  readonly eauNecessaireL: number;
};

export type Rejet = { readonly cle: string; readonly nom: string; readonly raison: string };
export type CaseRoue = { readonly cle: string; readonly nom: string; readonly evaluation: Evaluation; readonly probabilite: number };

export type Tirage =
  | { readonly ouverte: true; readonly cases: readonly CaseRoue[]; readonly gagnante: CaseRoue; readonly rejetees: readonly Rejet[] }
  | { readonly ouverte: false; readonly raison: string; readonly rejetees: readonly Rejet[] };

/** Aller-retour position → destination → position, via la vraie logique de trajet (Tobler). */
export function evaluer(position: PointTrajet, dest: Destination, contraintes: Contraintes): Evaluation {
  const parts = troncons([position, dest.point, position], contraintes.facteurVitesse ?? 1);
  let distanceM = 0;
  let dureeH = 0;
  let deniveleMonteeM = 0;
  for (const t of parts) {
    distanceM += t.distanceM;
    dureeH += t.dureeH;
    if (t.deniveleM !== null && t.deniveleM > 0) deniveleMonteeM += t.deniveleM;
  }
  const eauNecessaireL = dureeH > 0 ? calculerBesoins(dureeH, contraintes.difficulte).eauLitres : 0;
  return { distanceM, dureeMin: dureeH * 60, deniveleMonteeM, eauNecessaireL };
}

/** La destination est-elle à retirer de la roue, et pourquoi ? null = elle reste (sûre). */
export function raisonRejet(e: Evaluation, c: Contraintes): string | null {
  if (e.distanceM <= 0) return "déjà sur place";
  if (e.eauNecessaireL > c.eauRestanteL) {
    return `eau insuffisante : ${e.eauNecessaireL.toFixed(1)} L pour l'aller-retour, ${c.eauRestanteL.toFixed(1)} L au sac`;
  }
  if (e.dureeMin > c.minutesAvantNuit) {
    return `retour après la nuit : ${Math.round(e.dureeMin)} min pour ${c.minutesAvantNuit} min de jour`;
  }
  return null;
}

/**
 * Taille de la case selon la proximité et la marge de sécurité, dans ]0, 1].
 * Prudente : plus c'est court et avec de la marge avant la nuit, plus la case est grande.
 * Audacieuse : on aplatit pour faire remonter les destinations plus lointaines (mais sûres).
 */
export function poidsProximite(e: Evaluation, c: Contraintes, audace: Audace): number {
  const margeTemps = Math.max(0, c.minutesAvantNuit - e.dureeMin) / Math.max(1, c.minutesAvantNuit);
  if (audace === "audacieuse") return 0.35 + 0.65 * (1 - margeTemps);
  return 0.1 + 0.9 * margeTemps;
}

function echantillonThompson(cle: string, historique: readonly SortiePassee[], alea: Alea): number {
  let finis = 0;
  let abandons = 0;
  for (const s of historique) {
    if (s.cle !== cle) continue;
    if (s.bouclee) finis += 1;
    else abandons += 1;
  }
  // A priori Bêta(1,1) uniforme : sans historique, toutes les destinations partent à égalité d'espérance.
  return tirerBeta(1 + finis, 1 + abandons, alea);
}

function tirerCase(cases: readonly CaseRoue[], alea: Alea): CaseRoue {
  const x = alea();
  let cumul = 0;
  for (const c of cases) {
    cumul += c.probabilite;
    if (x <= cumul) return c;
  }
  return cases[cases.length - 1];
}

/**
 * Lance la roulette : retire les destinations non sûres, pondère les cotes des rescapées,
 * puis en tire une au hasard (crypto par défaut, injectable pour les tests).
 */
export function lancerRoulette(
  position: PointTrajet,
  destinations: readonly Destination[],
  contraintes: Contraintes,
  historique: readonly SortiePassee[] = [],
  options: { readonly audace?: Audace; readonly alea?: Alea } = {},
): Tirage {
  const audace = options.audace ?? "prudente";
  const alea = options.alea ?? aleaCrypto;
  const rejetees: Rejet[] = [];

  if (contraintes.risqueChaleur === "eleve") {
    for (const d of destinations) rejetees.push({ cle: d.cle, nom: d.nom, raison: "risque de coup de chaleur élevé" });
    return { ouverte: false, raison: "La table est fermée aujourd'hui : risque de coup de chaleur élevé.", rejetees };
  }

  const retenues: { dest: Destination; evaluation: Evaluation; poids: number }[] = [];
  for (const dest of destinations) {
    const evaluation = evaluer(position, dest, contraintes);
    const raison = raisonRejet(evaluation, contraintes);
    if (raison !== null) {
      rejetees.push({ cle: dest.cle, nom: dest.nom, raison });
      continue;
    }
    const poids = poidsProximite(evaluation, contraintes, audace) * echantillonThompson(dest.cle, historique, alea);
    retenues.push({ dest, evaluation, poids });
  }

  if (retenues.length === 0) {
    return { ouverte: false, raison: "La table est fermée aujourd'hui : aucune destination sûre à portée.", rejetees };
  }

  const total = retenues.reduce((s, r) => s + r.poids, 0);
  const cases: CaseRoue[] = retenues
    .map((r) => ({ cle: r.dest.cle, nom: r.dest.nom, evaluation: r.evaluation, probabilite: r.poids / total }))
    .sort((a, b) => b.probabilite - a.probabilite);

  return { ouverte: true, cases, gagnante: tirerCase(cases, alea), rejetees };
}
