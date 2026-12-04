import { SEUIL_MOYENNE_MS } from "@/lib/domain/qg";
import type { TendanceVigilance } from "@/lib/domain/qg-contrat";
import { cx } from "@/components/ui/classes";
import { decrireTendance } from "./textes";

/** Cadre logique du graphique : étiré en largeur par le SVG, sans bibliothèque. */
export const GRAPHIQUE = { largeur: 240, hauteur: 64, marge: 6 } as const;

export type PointGraphique = { x: number; y: number };

/** Ordonnée d'un temps : échelle couvrant les valeurs et la référence ; étendue nulle (valeurs égales) : au milieu. */
function echelle(valeurs: readonly number[], reference: number | null): (v: number) => number {
  const { hauteur, marge } = GRAPHIQUE;
  const bornes = reference === null ? valeurs : [...valeurs, reference];
  const min = Math.min(...bornes);
  const etendue = Math.max(...bornes) - min;
  return (v) => (etendue === 0 ? hauteur / 2 : Math.round((marge + ((v - min) / etendue) * (hauteur - 2 * marge)) * 10) / 10);
}

/** Place les temps de réaction dans le cadre : le plus ancien à gauche, le plus lent en bas (temps long = vigilance basse). */
export function placerPoints(valeurs: readonly number[], reference: number | null = null): PointGraphique[] {
  const { largeur, marge } = GRAPHIQUE;
  const y = echelle(valeurs, reference);
  const pas = valeurs.length > 1 ? (largeur - 2 * marge) / (valeurs.length - 1) : 0;
  return valeurs.map((v, i) => ({ x: valeurs.length > 1 ? marge + i * pas : largeur / 2, y: y(v) }));
}

/** Ordonnée de la référence avec la même échelle que les points. */
export function placerReference(valeurs: readonly number[], reference: number): number {
  return echelle(valeurs, reference)(reference);
}

/**
 * Mini-graphique des temps de réaction (tableau du QG et page du test) : trait à l'encre, tests lents (au-delà du seuil
 * de vigilance moyenne) marqués d'un point plein, moyenne de l'explorateur en tirets. Le sens est porté par aria-label.
 */
export function MiniGraphique({ tendance, className }: Readonly<{ tendance: Pick<TendanceVigilance, "serie" | "moyenneMs" | "ecartPourcent">; className?: string }>) {
  const description = decrireTendance(tendance);
  const valeurs = tendance.serie.map((m) => m.tempsMedianMs);
  if (valeurs.length === 0) {
    return (
      <p role="img" aria-label={description} className={cx("text-sm text-encre-2", className)}>
        Pas encore de courbe : aucun test de vigilance.
      </p>
    );
  }
  const points = placerPoints(valeurs, tendance.moyenneMs);
  const yMoyenne = tendance.moyenneMs === null ? null : placerReference(valeurs, tendance.moyenneMs);
  const ligne = points.map((p) => `${p.x},${p.y}`).join(" ");
  return (
    <svg
      role="img"
      aria-label={description}
      viewBox={`0 0 ${GRAPHIQUE.largeur} ${GRAPHIQUE.hauteur}`}
      className={cx("h-16 w-full overflow-visible", className)}
      fill="none"
    >
      {yMoyenne !== null && (
        <line
          data-role="moyenne"
          x1={0}
          x2={GRAPHIQUE.largeur}
          y1={yMoyenne}
          y2={yMoyenne}
          className="stroke-encre-3"
          strokeWidth={1}
          strokeDasharray="4 4"
          vectorEffect="non-scaling-stroke"
        />
      )}
      {points.length > 1 && (
        <polyline points={ligne} className="stroke-encre-2" strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      )}
      {points.map((p, i) => {
        const lent = valeurs[i] > SEUIL_MOYENNE_MS;
        const dernier = i === points.length - 1;
        return (
          <circle
            key={tendance.serie[i].date}
            data-lent={lent || undefined}
            cx={p.x}
            cy={p.y}
            r={dernier ? 3.5 : 2.5}
            className={lent ? "fill-danger stroke-danger" : "fill-surface stroke-encre"}
            strokeWidth={1.5}
          />
        );
      })}
    </svg>
  );
}
