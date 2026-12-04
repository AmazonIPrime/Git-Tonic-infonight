import { cx } from "@/components/ui/classes";

/**
 * Pastille numérotée d'une étape : disque à l'encre (inversé en sombre par les jetons), anneau couleur surface,
 * chiffre en gras. Jamais à l'accent : le bleu reste à la ligne d'itinéraire, au point GPS et aux pastilles A et B.
 * Trois rendus partagent ce dessin : la liste (React), la carte MapLibre (élément DOM) et l'aperçu (SVG).
 */
export const CLASSES_PASTILLE =
  "grid size-7 shrink-0 place-items-center rounded-full border-2 border-surface bg-encre text-sm leading-none font-bold text-surface tabular-nums shadow-[0_1px_3px_rgb(11_12_15/0.35)]";

/** Libellé lu par un lecteur d'écran : « Étape 2 : Puits de Gobabeb ». */
export function libellePastille(numero: number, nom?: string): string {
  return nom ? `Étape ${numero} : ${nom}` : `Étape ${numero}`;
}

/**
 * Pastille React. decorative : le numéro et le nom sont déjà écrits à côté (rangée de la liste), elle est masquée
 * aux lecteurs d'écran ; sinon c'est une image nommée.
 */
export function PastilleEtape({
  numero,
  nom,
  decorative = false,
  className,
}: Readonly<{ numero: number; nom?: string; decorative?: boolean; className?: string }>) {
  const accessibilite = decorative ? { "aria-hidden": true } : { role: "img", "aria-label": libellePastille(numero, nom) };
  return (
    <span data-etape={numero} className={cx(CLASSES_PASTILLE, className)} {...accessibilite}>
      {numero}
    </span>
  );
}

/**
 * Élément DOM pour un marqueur MapLibre (comme les pastilles A et B de marqueurs.ts) : texte réel, nommé, et un
 * toucher sur la pastille ne touche pas la carte dessous.
 */
export function elementPastilleEtape(numero: number, nom?: string): HTMLElement {
  const pastille = document.createElement("span");
  pastille.className = CLASSES_PASTILLE;
  pastille.textContent = String(numero);
  pastille.dataset.etape = String(numero);
  pastille.setAttribute("role", "img");
  pastille.setAttribute("aria-label", libellePastille(numero, nom));
  pastille.addEventListener("click", (e) => e.stopPropagation());
  return pastille;
}

/** Pastille dans le SVG de l'aperçu (cadre logique 480 × 320), centrée sur le point projeté. */
export function PastilleEtapeSvg({ x, y, numero }: Readonly<{ x: number; y: number; numero: number }>) {
  return (
    <g data-etape={numero}>
      <circle cx={x} cy={y} r={8.5} className="fill-encre stroke-surface" strokeWidth={2.5} />
      <text x={x} y={y} dy="0.35em" textAnchor="middle" fontSize={11} fontWeight={700} className="fill-surface">
        {numero}
      </text>
    </g>
  );
}
