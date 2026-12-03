"use client";

import "@fontsource-variable/inter";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "./classes";
import { FilAriane } from "./fil-ariane";
import { MenuRapide } from "./menu-rapide";
import { ScriptTheme } from "./theme";

/** Boîte flottante façon Bertillon : 14 px, filet fin, verre presque opaque (lisible sur le satellite en plein soleil). */
const BOITE_FLOTTANTE = "rounded-xl border border-ligne bg-surface/96 shadow-md backdrop-blur-xl";

/**
 * Barre du haut, de hauteur fixe (--hauteur-barre : la carte plein écran s'en sert).
 * Sur l'accueil (la carte plein écran), elle flotte au-dessus de la carte : le nom et le menu deviennent deux boîtes.
 * Ailleurs, elle reste dans le flux, sur le fond de page flouté.
 * z-[1050] : au-dessus des contrôles de la carte, sous son plein écran (1100). Sur la carte, elle descend sous l'encoche
 * (safe-area-inset-top, effective quand le viewport déclare viewport-fit=cover).
 * La police Inter (paquet @fontsource-variable/inter, OFL) et le script anti-flash du thème sont posés ici :
 * la barre est sur toutes les pages, et layout.tsx n'est pas au kit.
 */
/** Sur la carte, la barre s'écarte des bords arrondis et de l'encoche du téléphone (safe-area). */
const MARGES_CARTE = "pr-[max(0.5rem,env(safe-area-inset-right))] pl-[max(0.5rem,env(safe-area-inset-left))] md:pr-3 md:pl-3";

export function Barre() {
  const surCarte = usePathname() === "/";
  return (
    <>
      <ScriptTheme />
      <header
        className={cx(
          "top-0 z-[1050] h-(--hauteur-barre) shrink-0",
          surCarte
            ? "pointer-events-none fixed inset-x-0 mt-[max(0.5rem,env(safe-area-inset-top))]"
            : "sticky border-b border-ligne bg-fond/90 backdrop-blur-xl",
        )}
      >
        <div className={cx("mx-auto flex h-full items-center gap-3", surCarte ? MARGES_CARTE : "max-w-6xl px-4 md:px-8")}>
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
    </>
  );
}
