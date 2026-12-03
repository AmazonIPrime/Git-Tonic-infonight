import type { ButtonHTMLAttributes } from "react";
import { cx } from "./classes";
import { Icone, type NomIcone } from "./icones";

export type VarianteBouton = "primaire" | "secondaire" | "discret" | "danger";
export type TailleBouton = "md" | "lg" | "icone";
export type OptionsBouton = { variante?: VarianteBouton; taille?: TailleBouton; pleineLargeur?: boolean };

/** Bouton façon Bertillon : rayon 12 px, filet fin, demi-gras ; le principal est une teinte d'accent bordée, pas un aplat. */
const SOCLE =
  "inline-flex items-center justify-center gap-2 rounded-lg border font-semibold no-underline transition-colors select-none disabled:cursor-not-allowed disabled:opacity-45";
/** 44 px partout (cible du pouce) ; sur téléphone, le grand bouton se resserre (48 px, texte de base) pour laisser la place à la carte. */
const TAILLES: Record<TailleBouton, string> = {
  md: "min-h-11 px-3.5 text-base sm:px-4",
  lg: "min-h-12 px-4 text-base sm:min-h-14 sm:px-5 sm:text-lg",
  icone: "size-11 px-0",
};
const VARIANTES: Record<VarianteBouton, string> = {
  primaire: "border-accent-700/45 bg-linear-to-b from-accent-500/20 to-accent-500/8 text-accent-900 shadow-xs hover:from-accent-500/28 hover:to-accent-500/12",
  secondaire: "border-ligne bg-surface text-encre-2 shadow-xs hover:border-ligne-forte/40 hover:text-encre",
  discret: "border-transparent bg-transparent text-encre-2 hover:bg-creux hover:text-encre",
  danger: "border-danger/35 bg-danger-fond/60 text-danger hover:border-danger/60 hover:bg-danger-fond",
};

/** Classes d'un bouton du kit, aussi pour un lien habillé en bouton (`<Link className={classesBouton()}>`). */
export function classesBouton({ variante = "secondaire", taille = "md", pleineLargeur = false }: OptionsBouton = {}): string {
  return cx(SOCLE, TAILLES[taille], VARIANTES[variante], pleineLargeur && "w-full");
}

/** Bouton du kit : type « button » par défaut, préciser type="submit" dans un formulaire. Une bascule passe par GroupeBascule. */
export function Bouton({
  variante,
  taille,
  pleineLargeur,
  icone,
  type = "button",
  className,
  children,
  ...rest
}: Readonly<OptionsBouton & { icone?: NomIcone } & ButtonHTMLAttributes<HTMLButtonElement>>) {
  return (
    <button type={type} className={cx(classesBouton({ variante, taille, pleineLargeur }), className)} {...rest}>
      {icone && <Icone nom={icone} />}
      {children}
    </button>
  );
}
