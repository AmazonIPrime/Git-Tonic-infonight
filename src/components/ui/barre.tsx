"use client";

import "@fontsource-variable/inter";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "./classes";
import { FilAriane } from "./fil-ariane";
import { MenuRapide } from "./menu-rapide";

/** Boîte flottante façon Bertillon : 14 px, filet fin, verre presque opaque (lisible sur le satellite en plein soleil). */
const BOITE_FLOTTANTE = "rounded-xl border border-ligne bg-surface/96 shadow-md backdrop-blur-xl";

/**
 * Barre du haut, de hauteur fixe (--hauteur-barre : la carte plein écran s'en sert).
 * Sur l'accueil (la carte plein écran), elle flotte au-dessus de la carte : le nom et le menu deviennent deux boîtes.
 * Ailleurs, elle reste dans le flux, sur le fond de page flouté.
 * z-[1050] : au-dessus des contrôles Leaflet (1000), sous le plein écran de la carte (1100).
 * La police Inter (paquet @fontsource-variable/inter, OFL) est chargée ici : la barre est sur toutes les pages.
 */
export function Barre() {
  const surCarte = usePathname() === "/";
  return (
    <header
      className={cx(
        "top-0 z-[1050] h-(--hauteur-barre) shrink-0",
        surCarte ? "pointer-events-none fixed inset-x-0 mt-2" : "sticky border-b border-ligne bg-fond/90 backdrop-blur-xl",
      )}
    >
      <div className={cx("mx-auto flex h-full items-center gap-3", surCarte ? "px-2 md:px-3" : "max-w-6xl px-4 md:px-8")}>
        <Link
          href="/"
          aria-label="Explorateur, accueil"
          className={cx(
            "pointer-events-auto flex h-11 shrink-0 items-center px-3 text-[1.0625rem] font-semibold tracking-[-0.02em] text-encre no-underline",
            surCarte ? BOITE_FLOTTANTE : "-ml-3 rounded-lg",
          )}
        >
          explorateur
        </Link>
        <FilAriane />
        <div className="pointer-events-auto ml-auto shrink-0">
          <MenuRapide />
        </div>
      </div>
    </header>
  );
}
