import Link from "next/link";
import { cx } from "./classes";
import { Icone, type NomIcone } from "./icones";

export type VarianteTuile = "tuile" | "ligne" | "rangee";

/** Carte façon Bertillon (rx-card) : 14 px, filet fin ; la page courante prend la teinte d'accent bordée (chip active). */
const ACTIF = "border-accent-700/45 bg-linear-to-b from-accent-500/16 to-accent-500/6";
const REPOS = "border-ligne bg-surface hover:border-accent-700/35";
const PASTILLE = "grid size-9 shrink-0 place-items-center rounded-md border border-ligne bg-creux/70 text-encre-2 group-aria-[current=page]:border-accent-700/30 group-aria-[current=page]:text-accent-800";
const SOCLES: Record<VarianteTuile, string> = {
  tuile: "flex h-full min-h-24 flex-col justify-between gap-3 rounded-xl border p-3.5 transition-colors court:min-h-20 court:gap-2 court:p-3",
  ligne: "flex min-h-14 items-center gap-3 rounded-xl border px-3.5 py-2 transition-colors",
  // Sans bordure propre : c'est la liste parente qui en a une. Elle rogne ses bords, d'où le contour de focus en dedans.
  rangee: "flex min-h-16 items-center gap-4 px-4 py-3 focus-visible:outline-offset-[-3px]",
};
const RESUME: Record<VarianteTuile, string> = {
  // Le résumé s'efface sur un écran étroit ou bas : les sept entrées du menu tiennent sans défiler (360 × 640).
  tuile: "mt-0.5 block text-sm text-encre-2 max-[22.5rem]:hidden court:hidden",
  ligne: "hidden text-sm text-encre-2 sm:block",
  rangee: "block text-sm text-encre-2",
};

/** « Tu es ici » : masqué aux lecteurs d'écran, aria-current l'annonce déjà. */
const ICI = (
  <span aria-hidden="true" className="shrink-0 rounded-full border border-accent-700/40 px-2 py-0.5 text-xs font-semibold text-accent-800">
    Tu es ici
  </span>
);

type Proprietes = {
  href: string;
  titre: string;
  resume?: string;
  icone: NomIcone;
  actif?: boolean;
  variante?: VarianteTuile;
  onClick?: () => void;
};

/** Grande cible de navigation (menu rapide, accueil) : pastille d'icône, titre, résumé, page courante marquée. */
export function TuileLien({ href, titre, resume, icone, actif = false, variante = "tuile", onClick }: Readonly<Proprietes>) {
  const classes = cx("group text-encre no-underline", SOCLES[variante], actif ? ACTIF : REPOS);
  const pastille = (
    <span className={PASTILLE}>
      <Icone nom={icone} />
    </span>
  );
  const resumeRendu = resume && <span className={RESUME[variante]}>{resume}</span>;

  if (variante === "tuile") {
    return (
      <Link href={href} onClick={onClick} aria-current={actif ? "page" : undefined} className={classes}>
        <span className="flex items-start justify-between gap-2">
          {pastille}
          {actif && ICI}
        </span>
        <span>
          <span className="block font-semibold leading-snug">{titre}</span>
          {resumeRendu}
        </span>
      </Link>
    );
  }

  return (
    <Link href={href} onClick={onClick} aria-current={actif ? "page" : undefined} className={classes}>
      {pastille}
      <span className="min-w-0 flex-1">
        <span className="block font-semibold leading-snug">{titre}</span>
        {resumeRendu}
      </span>
      {actif ? ICI : <Icone nom="chevron" taille={18} className="text-encre-3 transition-transform group-hover:translate-x-0.5" />}
    </Link>
  );
}
