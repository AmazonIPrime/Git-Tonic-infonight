"use client";

import "@fontsource-variable/inter";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CARTE } from "@/components/navigation";
import { FilAriane } from "./fil-ariane";
import { MenuRapide } from "./menu-rapide";
import { ScriptTheme } from "./theme";

/**
 * Barre du haut, de hauteur fixe (--hauteur-barre), dans le flux, sur le fond de page flouté.
 * Sur la carte plein écran (/carte), elle s'efface : la carte porte son propre en-tête (retour, recherche, menu).
 * Le script anti-flash du thème reste posé sur toutes les pages, carte comprise.
 * La police Inter (paquet @fontsource-variable/inter, OFL) et le script du thème sont posés ici :
 * la barre est sur toutes les pages, et layout.tsx n'est pas au kit.
 */
export function Barre() {
  const chemin = usePathname();
  if (chemin === CARTE.href) return <ScriptTheme />;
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
