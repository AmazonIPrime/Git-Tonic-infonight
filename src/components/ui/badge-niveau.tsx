import type { ReactNode } from "react";
import { cx } from "./classes";
import { Icone } from "./icones";
import { NIVEAUX, type Niveau } from "./niveaux";

/** Étiquette de niveau : le mot et la forme d'icône sont toujours là, la couleur ne porte jamais seule le sens. */
export function BadgeNiveau({ niveau, children }: Readonly<{ niveau: Niveau; children?: ReactNode }>) {
  const n = NIVEAUX[niveau];
  return (
    <span className={cx("inline-flex min-h-7 items-center gap-1.5 rounded-full px-2.5 text-sm font-semibold", n.badge)}>
      <Icone nom={n.icone} taille={16} />
      {children ?? n.libelle}
    </span>
  );
}
