"use client";

import { useState, type ReactNode } from "react";
import { cx } from "@/components/ui/classes";
import { Icone } from "@/components/ui/icones";

/**
 * Panneau d'infos posé sur la carte : feuille en bas de l'écran sur mobile, panneau latéral sur grand écran.
 * Repliable pour libérer la carte ; replié, il ne garde que son résumé.
 */
export function Panneau({ titre, resume, children }: Readonly<{ titre: string; resume: ReactNode; children: ReactNode }>) {
  const [ouvert, setOuvert] = useState(true);
  const hauteur = ouvert ? "max-h-[45%] md:bottom-3" : "md:bottom-auto";
  return (
    <section
      aria-label={titre}
      className={`absolute inset-x-0 bottom-0 z-[1000] flex flex-col rounded-t-3xl border border-ligne bg-surface text-encre shadow-2xl md:inset-x-auto md:left-3 md:top-3 md:max-h-none md:w-96 md:rounded-2xl ${hauteur}`}
    >
      {/* En-tête pleine largeur : la base des boutons (fond, rayon, survol) est neutralisée ; shrink-0, sinon min-h-14 le laisse écraser son résumé. */}
      <button
        type="button"
        aria-expanded={ouvert}
        onClick={() => setOuvert(!ouvert)}
        className="flex min-h-14 w-full shrink-0 items-center gap-3 rounded-t-3xl rounded-b-none bg-transparent px-4 pb-3 pt-2 text-left hover:bg-transparent focus-visible:outline-offset-[-2px] md:rounded-t-2xl"
      >
        <span className="min-w-0 flex-1">
          <span aria-hidden="true" className="mx-auto mb-2 block h-1 w-10 rounded-full bg-ligne-forte md:hidden" />
          <span className="block text-base font-semibold">{titre}</span>
          <span className="block text-sm text-encre-2">{resume}</span>
        </span>
        <span className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-ligne-forte px-3 text-sm font-medium">
          {ouvert ? "Réduire" : "Ouvrir"}
          <Icone nom="chevron-bas" taille={16} className={cx("transition-transform duration-200", !ouvert && "rotate-180")} />
        </span>
      </button>
      {ouvert && <div className="space-y-4 overflow-y-auto border-t border-ligne px-4 pb-4 pt-4">{children}</div>}
    </section>
  );
}
