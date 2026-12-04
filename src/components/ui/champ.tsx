"use client";

import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react";
import { cx } from "./classes";
import { Icone } from "./icones";

/**
 * Classes d'un champ du kit : 44 px minimum, contour ligne-forte (4,83:1 en clair, 4,07:1 en sombre), focus accent.
 * Texte en text-base (17 px) : au-dessus des 16 px sous lesquels iOS zoome la page au focus.
 */
export function classesChamp(erreur = false): string {
  return cx(
    "block min-h-11 w-full rounded-lg border bg-surface px-3.5 py-2.5 text-base text-encre placeholder:text-encre-3 hover:border-encre-3 focus-visible:border-accent-700",
    erreur ? "border-danger" : "border-ligne-forte",
  );
}

type Habillage = { libelle: string; aide?: string; erreur?: string };

/** Libellé, aide et erreur autour d'un contrôle ; aide et erreur hors du label pour ne pas polluer le nom accessible. */
function Cadre({ id, libelle, aide, erreur, children }: Readonly<Habillage & { id: string; children: ReactNode }>) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-encre-2">
        {libelle}
      </label>
      {children}
      {aide && (
        <p id={`${id}-aide`} className="mt-1 text-sm text-encre-2">
          {aide}
        </p>
      )}
      {erreur && (
        <p id={`${id}-erreur`} className="mt-1 flex items-center gap-1.5 text-sm font-medium text-danger">
          <Icone nom="danger" taille={16} />
          {erreur}
        </p>
      )}
    </div>
  );
}

function decritPar(id: string, aide?: string, erreur?: string): string | undefined {
  return [aide && `${id}-aide`, erreur && `${id}-erreur`].filter(Boolean).join(" ") || undefined;
}

/** Champ texte avec son libellé. */
export function Champ({ libelle, aide, erreur, className, ...rest }: Readonly<Habillage & InputHTMLAttributes<HTMLInputElement>>) {
  const id = useId();
  return (
    <Cadre id={id} libelle={libelle} aide={aide} erreur={erreur}>
      <input
        id={id}
        aria-invalid={erreur ? true : undefined}
        aria-describedby={decritPar(id, aide, erreur)}
        className={cx("mt-1.5", classesChamp(Boolean(erreur)), className)}
        {...rest}
      />
    </Cadre>
  );
}

/** Liste de choix avec son libellé et un chevron dessiné. */
export function ChampChoix({ libelle, aide, erreur, className, children, ...rest }: Readonly<Habillage & SelectHTMLAttributes<HTMLSelectElement>>) {
  const id = useId();
  return (
    <Cadre id={id} libelle={libelle} aide={aide} erreur={erreur}>
      <div className="relative mt-1.5">
        <select
          id={id}
          aria-invalid={erreur ? true : undefined}
          aria-describedby={decritPar(id, aide, erreur)}
          className={cx(classesChamp(Boolean(erreur)), "appearance-none pr-10", className)}
          {...rest}
        >
          {children}
        </select>
        <Icone nom="chevron-bas" taille={18} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-encre-3" />
      </div>
    </Cadre>
  );
}
