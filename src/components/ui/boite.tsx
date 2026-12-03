import type { HTMLAttributes } from "react";
import { cx } from "./classes";

export type TonBoite = "surface" | "creux" | "matcha" | "danger" | "prudence";
export type RembourrageBoite = "aucun" | "md" | "lg";

const TONS: Record<TonBoite, string> = {
  surface: "border-ligne bg-surface shadow-sm",
  creux: "border-transparent bg-creux",
  matcha: "border-matcha-100 bg-matcha-50",
  danger: "border-danger/40 bg-danger-fond",
  prudence: "border-prudence/50 bg-prudence-fond",
};
const REMBOURRAGES: Record<RembourrageBoite, string> = { aucun: "", md: "p-5", lg: "p-6 md:p-8" };

/** Boîte arrondie (nommée Boite : « Carte » désigne déjà la carte Leaflet). */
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
