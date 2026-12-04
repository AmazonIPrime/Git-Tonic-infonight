"use client";

import "@fontsource-variable/inter";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icone } from "./icones";
import { MenuRapide } from "./menu-rapide";
import { ScriptTheme } from "./theme";

/**
 * Barre du haut, de hauteur fixe (--hauteur-barre), dans le flux, sur le fond de page flouté.
 * Accueil : le titre « Namib » à gauche. Ailleurs : pas de titre de marque, seulement le retour à l'accueil ; le menu est
 * à droite partout. Sur /carte, la carte occupe l'écran sous la barre et pose sa recherche « Où aller ? » en dessous.
 * La police Inter (paquet @fontsource-variable/inter, OFL) et le script du thème sont posés ici :
 * la barre est sur toutes les pages, et layout.tsx n'est pas au kit.
 */
export function Barre() {
  const accueil = usePathname() === "/";
  return (
    <>
      <ScriptTheme />
      <header className="sticky top-0 z-[1050] h-(--hauteur-barre) shrink-0 border-b border-ligne bg-fond/90 backdrop-blur-xl">
        <div className="mx-auto flex h-full max-w-6xl items-center gap-3 px-4 md:px-8">
          {accueil ? (
            <p className="text-[1.0625rem] font-semibold tracking-[-0.02em] text-encre">Namib</p>
          ) : (
            <Link
              href="/"
              aria-label="Retour à l'accueil"
              className="grid size-11 shrink-0 place-items-center rounded-lg border border-ligne bg-surface text-encre shadow-md no-underline transition-colors hover:bg-creux"
            >
              <Icone nom="retour" taille={20} />
            </Link>
          )}
          <div className="ml-auto shrink-0">
            <MenuRapide />
          </div>
        </div>
      </header>
    </>
  );
}
