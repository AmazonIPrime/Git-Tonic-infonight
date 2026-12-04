import type { ReactNode } from "react";
import { Boite } from "@/components/ui/boite";
import { cx } from "@/components/ui/classes";

/** Boîte du cockpit : titre, contenu et ligne de source (d'où vient la donnée, à quelle heure). */
export function BoiteCockpit({
  id,
  titre,
  source,
  className,
  children,
}: Readonly<{ id: string; titre: string; source?: string; className?: string; children: ReactNode }>) {
  return (
    <Boite as="section" rembourrage="lg" aria-labelledby={id} className={cx("flex flex-col", className)}>
      <h2 id={id} className="mb-3 text-lg font-semibold tracking-[-0.01em]">
        {titre}
      </h2>
      {children}
      {source && <p className="mt-auto pt-3 text-xs text-encre-3">{source}</p>}
    </Boite>
  );
}

/** Chiffre en gras avec son libellé ; sans valeur réelle, « Indisponible », jamais un chiffre inventé. */
export function Chiffre({
  libelle,
  valeur,
  unite,
  note,
}: Readonly<{ libelle: string; valeur: string | null; unite?: string; note?: string }>) {
  return (
    <div className="flex min-w-0 flex-col-reverse justify-end gap-0.5 rounded-xl border border-ligne bg-creux/50 px-3 py-2">
      <dt className="text-xs font-medium text-encre-3">{libelle}</dt>
      <dd>
        {valeur === null ? (
          <span className="text-base font-medium text-encre-3">Indisponible</span>
        ) : (
          <span className="text-2xl leading-tight font-semibold tracking-[-0.02em] whitespace-nowrap tabular-nums">
            {valeur}
            {unite && <span className="ml-1 text-sm font-medium text-encre-3">{unite}</span>}
          </span>
        )}
        {note && <span className="block text-xs text-encre-3">{note}</span>}
      </dd>
    </div>
  );
}

export const GRILLE_CHIFFRES = "grid grid-cols-2 gap-2";
