"use client";

import { useState, type ReactNode } from "react";
import { cx } from "@/components/ui/classes";
import { Icone } from "@/components/ui/icones";
import { grandEcran } from "./affichage";

/** Hauteur de la feuille fermée (une ligne) : réserve par défaut du bas de la carte sur téléphone. */
export const HAUTEUR_FEUILLE_FERMEE = "4.5rem";

/**
 * Panneau d'infos posé sur la carte : feuille en bas de l'écran sur téléphone, fermée en une ligne au départ
 * pour laisser la carte au pouce ; panneau latéral ouvert sur grand écran.
 */
export function Panneau({ titre, resume, ouvrirSur, children }: Readonly<{ titre: string; resume: ReactNode; ouvrirSur?: string | number | null; children: ReactNode }>) {
  // Ouvert d'emblée sur grand écran, ou quand la page le demande dès l'ouverture (trajet chargé depuis l'accueil).
  const [ouvert, setOuvert] = useState(() => grandEcran() || (ouvrirSur !== undefined && ouvrirSur !== null));
  // Une nouvelle valeur (itinéraire calculé, trajet chargé) ouvre la feuille : ajustement pendant le rendu.
  const [declencheur, setDeclencheur] = useState(ouvrirSur);
  if (ouvrirSur !== declencheur) {
    setDeclencheur(ouvrirSur);
    if (ouvrirSur !== undefined && ouvrirSur !== null) setOuvert(true);
  }
  return (
    <section
      data-obstacle-carte=""
      aria-label={titre}
      className={cx(
        "absolute inset-x-2 bottom-[max(0.5rem,env(safe-area-inset-bottom))] z-30 flex flex-col rounded-3xl border border-ligne bg-surface text-encre shadow-xl",
        "md:inset-x-auto md:left-3 md:top-[var(--haut-panneau,0.75rem)] md:w-96 md:rounded-2xl",
        ouvert ? "max-h-[min(65dvh,calc(100%-5rem))] md:bottom-3 md:max-h-none" : "md:bottom-auto",
      )}
    >
      {/* En-tête d'une ligne, toute la largeur : la base des boutons (fond, rayon, survol) est neutralisée. */}
      <button
        type="button"
        aria-expanded={ouvert}
        onClick={() => setOuvert(!ouvert)}
        className="relative flex min-h-14 w-full shrink-0 items-center gap-3 rounded-t-3xl rounded-b-none bg-transparent px-4 py-2 text-left font-normal hover:bg-transparent focus-visible:outline-offset-[-2px] md:rounded-t-2xl"
      >
        {/* Poignée : la feuille s'ouvre d'un toucher sur toute la ligne. */}
        <span aria-hidden="true" className="absolute top-1.5 left-1/2 h-1 w-9 -translate-x-1/2 rounded-full bg-ligne-forte/60 md:hidden" />
        <span className="flex min-w-0 flex-1 items-baseline gap-2">
          <span className="shrink-0 text-base font-semibold tracking-[-0.01em]">{titre}</span>
          <span className="truncate text-sm text-encre-3">{resume}</span>
        </span>
        <span className="sr-only">{ouvert ? "Réduire" : "Ouvrir"}</span>
        <Icone nom="chevron-bas" taille={20} className={cx("shrink-0 text-encre-2 transition-transform duration-200", !ouvert && "rotate-180")} />
      </button>
      {ouvert && <div className="space-y-3 overflow-y-auto overscroll-contain border-t border-ligne px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{children}</div>}
    </section>
  );
}
