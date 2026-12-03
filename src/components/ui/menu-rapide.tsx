"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ACCUEIL, CARTE, CHANTIERS, routeCourante } from "@/components/navigation";
import { Bouton } from "./bouton";
import { cx } from "./classes";
import { Icone } from "./icones";
import { BoutonTheme } from "./theme";
import { TuileLien } from "./tuile-lien";

const FEUILLE = [
  // Mobile : boîte flottante en bas, à portée du pouce, détachée des bords et des zones sûres (encoche, barre d'accueil).
  "fixed top-auto right-[max(0.5rem,env(safe-area-inset-right))] bottom-[max(0.5rem,env(safe-area-inset-bottom))] left-[max(0.5rem,env(safe-area-inset-left))]",
  "m-0 max-h-[88dvh] w-auto max-w-none overflow-y-auto",
  "rounded-3xl border border-ligne bg-surface p-0 text-encre shadow-2xl backdrop:bg-voile backdrop:backdrop-blur-[2px]",
  // Grand écran : panneau ancré sous la barre, aligné sur le bouton Menu.
  "md:left-auto md:right-[max(2rem,calc((100vw-72rem)/2+2rem))] md:top-[calc(var(--hauteur-barre)+0.5rem)] md:bottom-auto md:w-[26rem] md:rounded-2xl md:border",
  // Entrée douce (coupée par prefers-reduced-motion).
  "translate-y-2 opacity-0 transition-[opacity,translate,overlay,display] transition-discrete duration-200 ease-(--ease-sortie)",
  "open:translate-y-0 open:opacity-100 starting:open:translate-y-2 starting:open:opacity-0",
].join(" ");

/**
 * Bouton « Menu » toujours visible et panneau de grosses tuiles (dialog natif : focus piégé, Échap, retour du focus).
 * `iconeSeule` : bouton carré de 48 px sans le mot (en-tête de la carte), le nom reste pour les lecteurs d'écran.
 */
export function MenuRapide({ iconeSeule = false }: Readonly<{ iconeSeule?: boolean }>) {
  const ref = useRef<HTMLDialogElement>(null);
  const [ouvert, setOuvert] = useState(false);
  const chemin = usePathname();
  /** Page courante : accueil, carte ou route de chantier (ou sous-route) ; aucune sur une page inconnue (404). */
  const courante = routeCourante(chemin);

  // Une navigation ferme le menu : opération DOM, l'état suit via onClose.
  useEffect(() => {
    const d = ref.current;
    if (d?.open) d.close();
  }, [chemin]);

  function fermer() {
    if (ref.current?.open) ref.current.close();
  }

  function ouvrir() {
    const d = ref.current;
    if (!d) return;
    d.showModal();
    setOuvert(true);
    // autoFocus de React ne joue qu'au montage : le dialog est monté fermé, on place le focus à la main
    // sur la page courante, sinon (page inconnue) sur la première tuile.
    (d.querySelector<HTMLElement>('nav [aria-current="page"]') ?? d.querySelector<HTMLElement>("nav a"))?.focus();
  }

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={ouvert}
        aria-controls="menu-rapide"
        onClick={ouvrir}
        className={cx(
          "inline-flex items-center gap-2 rounded-xl border border-ligne bg-surface/96 text-base font-semibold text-encre shadow-md backdrop-blur-xl transition-colors hover:border-accent-700/35",
          iconeSeule ? "size-12 justify-center" : "h-11 px-3.5",
        )}
      >
        <Icone nom="menu" taille={iconeSeule ? 22 : 20} />
        {iconeSeule ? <span className="sr-only">Menu</span> : "Menu"}
      </button>
      <dialog
        id="menu-rapide"
        ref={ref}
        aria-labelledby="menu-rapide-titre"
        onClose={() => setOuvert(false)}
        onClick={(e) => {
          if (e.target === e.currentTarget) fermer();
        }}
        className={FEUILLE}
      >
        <div className="p-3 sm:p-4 md:p-5">
          <span aria-hidden="true" className="mx-auto mb-3 block h-1 w-10 rounded-full bg-ligne-forte court:mb-2 md:hidden" />
          <div className="mb-3 flex items-center gap-2 sm:mb-4 court:mb-2">
            <h2 id="menu-rapide-titre" className="mr-auto text-lg font-semibold tracking-[-0.01em]">
              Aller à
            </h2>
            <BoutonTheme />
            <Bouton variante="discret" taille="icone" aria-label="Fermer le menu" onClick={fermer}>
              <Icone nom="fermer" taille={22} />
            </Bouton>
          </div>
          <nav aria-label="Navigation principale">
            {/* Téléphone : une colonne de rangées de 56 px, titre seul (tient sans défiler à 390 × 844). Plus large : grille de tuiles. */}
            <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 sm:gap-2">
              <li className="sm:col-span-2">
                <TuileLien variante="ligne" {...ACCUEIL} actif={courante === ACCUEIL.href} onClick={fermer} />
              </li>
              <li className="sm:col-span-2">
                <TuileLien variante="ligne" {...CARTE} actif={courante === CARTE.href} onClick={fermer} />
              </li>
              {CHANTIERS.map((c) => (
                <li key={c.href}>
                  <TuileLien href={c.href} titre={c.titre} resume={c.resume} icone={c.icone} actif={courante === c.href} onClick={fermer} />
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </dialog>
    </>
  );
}
