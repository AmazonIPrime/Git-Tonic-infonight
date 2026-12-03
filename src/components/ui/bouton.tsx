import type { ButtonHTMLAttributes } from "react";
import { cx } from "./classes";
import { Icone, type NomIcone } from "./icones";

export type VarianteBouton = "primaire" | "secondaire" | "discret" | "danger";
export type TailleBouton = "md" | "lg" | "icone";
export type OptionsBouton = { variante?: VarianteBouton; taille?: TailleBouton; pleineLargeur?: boolean };

const SOCLE =
  "inline-flex items-center justify-center gap-2 rounded-xl border font-medium no-underline transition-colors select-none disabled:cursor-not-allowed disabled:opacity-45";
const TAILLES: Record<TailleBouton, string> = { md: "min-h-11 px-4 text-base", lg: "min-h-14 px-5 text-lg", icone: "size-11 px-0" };
const VARIANTES: Record<VarianteBouton, string> = {
  primaire: "border-matcha-800 bg-matcha-800 text-sur-accent shadow-sm hover:border-matcha-900 hover:bg-matcha-900",
  secondaire: "border-ligne-forte bg-surface text-encre shadow-xs hover:bg-creux",
  discret: "border-transparent bg-transparent text-encre-2 hover:bg-creux hover:text-encre",
  danger: "border-ligne-forte bg-surface text-danger hover:border-danger hover:bg-danger-fond",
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
