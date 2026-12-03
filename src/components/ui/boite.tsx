import type { HTMLAttributes } from "react";
import { cx } from "./classes";

export type TonBoite = "surface" | "creux" | "accent" | "danger" | "prudence";
export type RembourrageBoite = "aucun" | "md" | "lg";

const TONS: Record<TonBoite, string> = {
  surface: "border-ligne bg-surface shadow-md",
  creux: "border-ligne bg-creux/60",
  accent: "border-accent-700/30 bg-linear-to-b from-accent-500/12 to-accent-500/4",
  danger: "border-danger/35 bg-danger-fond",
  prudence: "border-prudence/50 bg-prudence-fond",
};
const REMBOURRAGES: Record<RembourrageBoite, string> = { aucun: "", md: "p-4", lg: "p-5 md:p-6" };

/** Boîte façon Bertillon : section arrondie à 18 px, filet fin, ombre douce (nommée Boite : « Carte » désigne déjà la carte Leaflet). */
export function Boite({
  as = "div",
  ton = "surface",
  rembourrage = "md",
  className,
  children,
  ...rest
}: Readonly<{ as?: "div" | "section" | "article" | "li" | "aside"; ton?: TonBoite; rembourrage?: RembourrageBoite } & HTMLAttributes<HTMLElement>>) {
  const Balise = as;
  return (
    <Balise className={cx("rounded-2xl border", TONS[ton], REMBOURRAGES[rembourrage], className)} {...rest}>
      {children}
    </Balise>
  );
}
