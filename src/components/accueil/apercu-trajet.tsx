import type { CSSProperties } from "react";
import type { PointGps } from "@/lib/domain/trajet";
import { PastilleEtapeSvg } from "@/components/etapes/pastille";
import { cx } from "@/components/ui/classes";
import { CADRE, cadrerTrajet, TUILE, urlTuile, type Tuile } from "./projection";

const pourcent = (v: number, total: number) => `${((v / total) * 100).toFixed(3)}%`;
/** Un pixel de recouvrement entre tuiles voisines : pas de jour d'un demi-pixel entre elles. */
const cote = (total: number) => `calc(${pourcent(TUILE, total)} + 1px)`;

/**
 * Tuile de fond : les deux adresses (claire et sombre) passent en variables CSS ; seule celle du thème affiché
 * (classe « sombre » de <html>) est appliquée, donc téléchargée. Pas de JavaScript, pas d'éclair au chargement.
 */
function styleTuile(t: Tuile): CSSProperties {
  return {
    left: pourcent(t.gauche, CADRE.largeur),
    top: pourcent(t.haut, CADRE.hauteur),
    width: cote(CADRE.largeur),
    height: cote(CADRE.hauteur),
    "--tuile-clair": `url("${urlTuile("clair", t)}")`,
    "--tuile-sombre": `url("${urlTuile("sombre", t)}")`,
  } as CSSProperties;
}

/**
 * Aperçu d'un trajet sans WebGL (plusieurs cartes à l'écran) : tuiles raster Esri et tracé SVG, cadrés par projection.ts.
 * Le cadre logique 3:2 couvre le parent (rogné sur les côtés, aligné en haut) : le tracé reste dans la zone visible.
 */
export function ApercuTrajet({ points, etapes = [], className }: Readonly<{ points: readonly PointGps[]; etapes?: readonly PointGps[]; className?: string }>) {
  const apercu = cadrerTrajet(points, etapes);
  const classes = cx("absolute inset-0 overflow-hidden bg-creux [container-type:size]", className);
  if (!apercu) return <div className={classes} data-testid="apercu-trajet" />;
  return (
    <div className={classes} data-testid="apercu-trajet">
      <div aria-hidden="true" className="absolute top-0 left-1/2 aspect-[3/2] w-[max(100cqw,150cqh)] -translate-x-1/2">
        {apercu.tuiles.map((t) => (
          <span
            key={`${t.x}-${t.y}-${t.gauche}`}
            data-tuile={`${t.z}/${t.x}/${t.y}`}
            className="absolute bg-cover [background-image:var(--tuile-clair)] sombre:[background-image:var(--tuile-sombre)]"
            style={styleTuile(t)}
          />
        ))}
        <svg viewBox={`0 0 ${CADRE.largeur} ${CADRE.hauteur}`} className="absolute inset-0 size-full" fill="none">
          <path d={apercu.chemin} className="stroke-surface" strokeWidth={10} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          <path d={apercu.chemin} className="stroke-accent-500" strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          {apercu.etapes.map((p, i) => (
            <PastilleEtapeSvg key={`${p.x},${p.y},${i}`} x={p.x} y={p.y} numero={i + 1} />
          ))}
          <circle data-extremite="depart" cx={apercu.depart.x} cy={apercu.depart.y} r={6} className="fill-accent-500 stroke-surface" strokeWidth={2.5} />
          <circle data-extremite="arrivee" cx={apercu.arrivee.x} cy={apercu.arrivee.y} r={7.5} className="fill-surface stroke-accent-500" strokeWidth={3.5} />
        </svg>
      </div>
      <span className="absolute top-2.5 left-2.5 rounded-sm bg-surface/80 px-1.5 py-px text-[0.625rem] leading-tight text-encre-2">
        © Esri © OpenStreetMap
      </span>
    </div>
  );
}
