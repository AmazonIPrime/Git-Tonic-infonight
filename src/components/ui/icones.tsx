import type { ReactNode } from "react";
import { cx } from "./classes";

export type NomIcone =
  | "menu"
  | "corbeille"
  | "fermer"
  | "accueil"
  | "boussole"
  | "thermometre"
  | "liste"
  | "sac"
  | "trace"
  | "signal"
  | "couches"
  | "localiser"
  | "repere"
  | "plein-ecran"
  | "reduire"
  | "plus"
  | "moins"
  | "chevron"
  | "chevron-bas"
  | "fleche"
  | "danger"
  | "prudence"
  | "ok"
  | "info"
  | "lune"
  | "soleil"
  | "retour"
  | "recherche";

/** Point plein (cercles marqués « point » dans le dessin) : rempli, sans trait. */
function Point({ cx: x, cy: y, r = 0.9 }: Readonly<{ cx: number; cy: number; r?: number }>) {
  return <circle cx={x} cy={y} r={r} fill="currentColor" stroke="none" />;
}

/** Icônes au trait fin (1,5 px sur une grille de 24), dessinées pour l'appli. */
const CHEMINS: Record<NomIcone, ReactNode> = {
  menu: (
    <>
      <rect x="4" y="4" width="6.5" height="6.5" rx="1.75" />
      <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.75" />
      <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.75" />
      <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.75" />
    </>
  ),
  fermer: <path d="M6 6l12 12M18 6 6 18" />,
  corbeille: <path d="M4 7h16M10 7V4.5h4V7M6.5 7l.9 12.1a1 1 0 0 0 1 .9h7.2a1 1 0 0 0 1-.9L17.5 7M10 11v5.5M14 11v5.5" />,
  retour: <path d="M19 12H5M11 6l-6 6 6 6" />,
  recherche: (
    <>
      <circle cx="10.5" cy="10.5" r="6" />
      <path d="m15 15 5 5" />
    </>
  ),
  accueil: <path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z" />,
  boussole: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m15.5 8.5-2 5-5 2 2-5z" />
    </>
  ),
  thermometre: (
    <>
      <path d="M10 14.76V5a2 2 0 1 1 4 0v9.76a4 4 0 1 1-4 0z" />
      <path d="M12 9v7" />
    </>
  ),
  liste: (
    <>
      <path d="M9 6h11M9 12h11M9 18h11" />
      <Point cx={5} cy={6} r={1} />
      <Point cx={5} cy={12} r={1} />
      <Point cx={5} cy={18} r={1} />
    </>
  ),
  sac: (
    <>
      <path d="M6 10a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v9a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1z" />
      <path d="M9.5 6V5a2.5 2.5 0 0 1 5 0v1" />
      <path d="M9 14h6" />
    </>
  ),
  trace: (
    <>
      <circle cx="6" cy="18" r="2" />
      <circle cx="18" cy="6" r="2" />
      <path d="M8 18h5a3 3 0 0 0 0-6h-2a3 3 0 0 1 0-6h5" />
    </>
  ),
  signal: (
    <>
      <circle cx="12" cy="10" r="1.5" />
      <path d="M12 11.5V20" />
      <path d="M8.5 6.5a5 5 0 0 0 0 7M15.5 6.5a5 5 0 0 1 0 7M5.6 3.6a9 9 0 0 0 0 12.8M18.4 3.6a9 9 0 0 1 0 12.8" />
    </>
  ),
  couches: (
    <>
      <path d="M12 3 2 8l10 5 10-5z" />
      <path d="m2 13 10 5 10-5" />
    </>
  ),
  localiser: (
    <>
      <circle cx="12" cy="12" r="7" />
      <circle cx="12" cy="12" r="2.5" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
    </>
  ),
  repere: (
    <>
      <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" />
      <circle cx="12" cy="10" r="2.25" />
    </>
  ),
  "plein-ecran": <path d="M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4" />,
  reduire: <path d="M9 4v4a1 1 0 0 1-1 1H4M20 9h-4a1 1 0 0 1-1-1V4M15 20v-4a1 1 0 0 1 1-1h4M4 15h4a1 1 0 0 1 1 1v4" />,
  plus: <path d="M12 5v14M5 12h14" />,
  moins: <path d="M5 12h14" />,
  chevron: <path d="m9 6 6 6-6 6" />,
  "chevron-bas": <path d="m6 9 6 6 6-6" />,
  fleche: <path d="M5 12h14M13 6l6 6-6 6" />,
  danger: (
    <>
      <path d="M8.2 3h7.6L21 8.2v7.6L15.8 21H8.2L3 15.8V8.2z" />
      <path d="M12 8v5" />
      <Point cx={12} cy={16.25} />
    </>
  ),
  prudence: (
    <>
      <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
      <path d="M12 9v4" />
      <Point cx={12} cy={16.75} />
    </>
  ),
  ok: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m8 12.5 2.75 2.75L16 10" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5" />
      <Point cx={12} cy={7.75} />
    </>
  ),
  lune: <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />,
  soleil: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.28 5.28l1.41 1.41M17.31 17.31l1.41 1.41M5.28 18.72l1.41-1.41M17.31 6.69l1.41-1.41" />
    </>
  ),
};

export const NOMS_ICONES = Object.keys(CHEMINS) as NomIcone[];

/** Icône décorative (aria-hidden) : le sens est toujours porté par un mot à côté. */
export function Icone({ nom, taille = 20, className }: Readonly<{ nom: NomIcone; taille?: number; className?: string }>) {
  return (
    <svg
      width={taille}
      height={taille}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={cx("shrink-0", className)}
    >
      {CHEMINS[nom]}
    </svg>
  );
}
