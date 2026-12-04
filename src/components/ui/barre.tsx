"use client";

import "@fontsource-variable/inter";
import Link from "next/link";
import { FilAriane } from "./fil-ariane";
import { MenuRapide } from "./menu-rapide";
import { ScriptTheme } from "./theme";

/**
 * Barre du haut, de hauteur fixe (--hauteur-barre), dans le flux, sur le fond de page flouté.
 * Elle reste sur TOUTES les pages, carte comprise : le nom « explorateur » à gauche, le menu à droite ; sur /carte,
 * la carte occupe l'écran sous elle et pose sa recherche « Où aller ? » en dessous.
 * La police Inter (paquet @fontsource-variable/inter, OFL) et le script du thème sont posés ici :
 * la barre est sur toutes les pages, et layout.tsx n'est pas au kit.
 */
export function Barre() {
  return (
    <>
      <ScriptTheme />
      <header className="sticky top-0 z-[1050] h-(--hauteur-barre) shrink-0 border-b border-ligne bg-fond/90 backdrop-blur-xl">
        <div className="mx-auto flex h-full max-w-6xl items-center gap-3 px-4 md:px-8">
          <Link
            href="/"
            aria-label="Explorateur, accueil"
            className="-ml-3 flex h-11 shrink-0 items-center rounded-lg px-3 text-[1.0625rem] font-semibold tracking-[-0.02em] text-encre no-underline"
          >
            explorateur
          </Link>
          <FilAriane />
          <div className="ml-auto shrink-0">
            <MenuRapide />
          </div>
        </div>
      </header>
    </>
  );
}
