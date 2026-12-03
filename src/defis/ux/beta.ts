/** Loi Bêta : tirage au sort (pour Thompson) et intervalle de crédibilité (pour la cote). */

/** Source de hasard : un nombre strictement compris entre 0 et 1. */
export type Alea = () => number;

export const aleaCrypto: Alea = () => {
  const [entier] = crypto.getRandomValues(new Uint32Array(1));
  return (entier + 0.5) / 2 ** 32;
};

/** Loi normale centrée réduite (méthode de Box-Muller). */
function normale(alea: Alea): number {
  return Math.sqrt(-2 * Math.log(alea())) * Math.cos(2 * Math.PI * alea());
}

/** Loi Gamma de forme >= 1 (rejet de Marsaglia et Tsang). */
function gamma(forme: number, alea: Alea): number {
  const d = forme - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    const x = normale(alea);
    const v = (1 + c * x) ** 3;
    if (v > 0 && Math.log(alea()) < (x * x) / 2 + d * (1 - v + Math.log(v))) return d * v;
  }
}

/** Un tirage dans Bêta(alpha, beta), avec alpha et beta >= 1. */
export function tirerBeta(alpha: number, beta: number, alea: Alea = aleaCrypto): number {
  const x = gamma(alpha, alea);
  return x / (x + gamma(beta, alea));
}

const PAS = 2000;

/** Bornes qui laissent 5 % de probabilité de chaque côté (intégration numérique, sans hasard). */
export function intervalle90(alpha: number, beta: number): { bas: number; haut: number } {
  const points = Array.from({ length: PAS }, (_, i) => (i + 0.5) / PAS);
  const logs = points.map((x) => (alpha - 1) * Math.log(x) + (beta - 1) * Math.log(1 - x));
  // On rapporte au maximum pour éviter que les exponentielles tombent à zéro.
  const sommet = Math.max(...logs);
  const poids = logs.map((l) => Math.exp(l - sommet));
  const masse = poids.reduce((a, b) => a + b, 0);
  const quantile = (q: number) => {
    let cumul = 0;
    const rang = poids.findIndex((p) => (cumul += p) >= q * masse);
    return points[rang];
  };
  return { bas: quantile(0.05), haut: quantile(0.95) };
}
