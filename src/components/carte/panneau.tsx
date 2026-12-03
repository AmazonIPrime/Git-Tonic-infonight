"use client";

import { useState, type ReactNode } from "react";

/**
 * Panneau d'infos posé sur la carte : feuille en bas de l'écran sur mobile, panneau latéral sur grand écran.
 * Repliable pour libérer la carte ; replié, il ne garde que son résumé.
 */
export function Panneau({ titre, resume, children }: Readonly<{ titre: string; resume: ReactNode; children: ReactNode }>) {
  const [ouvert, setOuvert] = useState(true);
  const hauteur = ouvert ? "max-h-[55%] md:bottom-3" : "md:bottom-auto";
  return (
    <section
      aria-label={titre}
      className={`absolute inset-x-0 bottom-0 z-[1000] flex flex-col rounded-t-2xl bg-background text-foreground shadow-2xl ring-1 ring-black/20 md:inset-x-auto md:left-3 md:top-3 md:max-h-none md:w-96 md:rounded-2xl ${hauteur}`}
    >
      <button type="button" aria-expanded={ouvert} onClick={() => setOuvert(!ouvert)} className="flex w-full items-center gap-3 px-4 pb-3 pt-2 text-left">
        <span className="min-w-0 flex-1">
          <span aria-hidden="true" className="mx-auto mb-2 block h-1.5 w-12 rounded-full bg-neutral-400 md:hidden" />
          <span className="block text-lg font-bold">{titre}</span>
          <span className="block">{resume}</span>
        </span>
        <span className="shrink-0 rounded-lg border-2 px-3 py-2 font-bold">{ouvert ? "Réduire" : "Ouvrir"}</span>
      </button>
      {ouvert && <div className="space-y-4 overflow-y-auto px-4 pb-4">{children}</div>}
    </section>
  );
}
