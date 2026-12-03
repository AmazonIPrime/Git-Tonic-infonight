import Link from "next/link";
import { FilAriane } from "./fil-ariane";
import { MenuRapide } from "./menu-rapide";

function Marque() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" focusable="false" className="shrink-0">
      <rect width="24" height="24" rx="7" className="fill-matcha-800" />
      <circle cx="15.5" cy="9" r="2.5" fill="none" strokeWidth="1.5" className="stroke-surface" />
      <path d="M4 17c3-3.2 6-3.2 8-1.6s5 1.6 8-1.4" fill="none" strokeWidth="1.5" strokeLinecap="round" className="stroke-surface" />
    </svg>
  );
}

/**
 * Barre du haut, opaque et de hauteur fixe (--hauteur-barre : la carte plein écran s'en sert).
 * z-[1050] : au-dessus des contrôles Leaflet (1000), sous le plein écran de la carte (1100).
 */
export function Barre() {
  return (
    <header className="sticky top-0 z-[1050] h-(--hauteur-barre) shrink-0 border-b border-ligne bg-fond">
      <div className="mx-auto flex h-full max-w-6xl items-center gap-3 px-4 md:px-8">
        <Link href="/" aria-label="Explorateur, accueil" className="flex h-11 min-w-11 shrink-0 items-center justify-center gap-2.5 rounded-lg text-encre">
          <Marque />
          <span className="hidden font-titre text-xl font-medium tracking-[-0.01em] sm:inline">Explorateur</span>
        </Link>
        <FilAriane />
        <div className="ml-auto shrink-0">
          <MenuRapide />
        </div>
      </div>
    </header>
  );
}
