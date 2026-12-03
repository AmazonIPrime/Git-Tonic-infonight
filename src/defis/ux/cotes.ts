/**
 * Apprentissage en ligne : bandit Bêta-Bernoulli, échantillonnage de Thompson.
 * Chaque carte est un « bras » ; la récompense est « problème trouvé ».
 */
import { aleaCrypto, intervalle90, tirerBeta, type Alea } from "./beta";
import type { Carte, Genre } from "./paquet";

export type Observation = { cle: string; genre: Genre; titre: string; probleme: boolean; date: string };

/** Poids maximal, en observations, de ce qu'une carte emprunte aux contrôles du même genre. */
export const EMPRUNT_MAX = 4;
/** En dessous de ce nombre d'observations, la cote est annoncée comme fragile. */
export const SEUIL_FIABLE = 5;
/** Une carte vérifiée reste dans la défausse pendant ce délai. */
export const DEFAUSSE_MINUTES = 120;

export type Cote = {
  alpha: number;
  beta: number;
  moyenne: number;
  bas: number;
  haut: number;
  /** Observations faites sur cette carte précise. */
  propres: number;
  /** Observations empruntées aux autres cartes du même genre. */
  empruntees: number;
};

const compter = (observations: readonly Observation[]) => {
  const problemes = observations.filter((o) => o.probleme).length;
  return { total: observations.length, problemes, conformes: observations.length - problemes };
};

function parametres(carte: Carte, historique: readonly Observation[]) {
  const propres = compter(historique.filter((o) => o.cle === carte.cle));
  const voisines = compter(historique.filter((o) => o.genre === carte.genre && o.cle !== carte.cle));
  const empruntees = Math.min(voisines.total, EMPRUNT_MAX);
  const poids = voisines.total === 0 ? 0 : empruntees / voisines.total;
  // A priori uniforme Bêta(1, 1) : sans observation, tout taux de problème est aussi plausible.
  const alpha = 1 + propres.problemes + poids * voisines.problemes;
  const beta = 1 + propres.conformes + poids * voisines.conformes;
  return { alpha, beta, propres: propres.total, empruntees };
}

export function coter(carte: Carte, historique: readonly Observation[]): Cote {
  const p = parametres(carte, historique);
  return { ...p, moyenne: p.alpha / (p.alpha + p.beta), ...intervalle90(p.alpha, p.beta) };
}

export function estDefaussee(carte: Carte, historique: readonly Observation[], maintenant: number): boolean {
  const limite = maintenant - DEFAUSSE_MINUTES * 60_000;
  return historique.some((o) => o.cle === carte.cle && Date.parse(o.date) > limite);
}

export function cartesATirer(paquet: readonly Carte[], historique: readonly Observation[], maintenant = Date.now()) {
  return paquet.filter((c) => !estDefaussee(c, historique, maintenant));
}

/**
 * Les cartes signalées par le calcul de la sortie passent d'abord. Parmi les candidates,
 * on tire un taux plausible dans la loi Bêta de chacune et la plus forte valeur gagne :
 * les contrôles qui révèlent des problèmes sortent plus souvent, les méconnus gardent leur chance.
 */
export function choisirCarte(
  cartes: readonly Carte[],
  historique: readonly Observation[],
  alea: Alea = aleaCrypto,
): Carte | null {
  const signalees = cartes.filter((c) => c.signalements.length > 0);
  let choix: Carte | null = null;
  let record = -1;
  for (const carte of signalees.length > 0 ? signalees : cartes) {
    const { alpha, beta } = parametres(carte, historique);
    const valeur = tirerBeta(alpha, beta, alea);
    if (valeur > record) {
      record = valeur;
      choix = carte;
    }
  }
  return choix;
}
