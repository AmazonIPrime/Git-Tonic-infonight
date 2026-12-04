import Link from "next/link";
import { classesBouton } from "@/components/ui/bouton";
import { Icone } from "@/components/ui/icones";
import { GRILLE_HISTORIQUE, GRILLE_STATS, LIEN_CARTE, LIEN_RECHERCHE } from "./constantes";

/** Loupe (le kit d'icônes n'en a pas) : même trait de 1,5 sur une grille de 24. */
function Loupe() {
  return (
    <svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" aria-hidden="true" focusable="false" className="shrink-0">
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4.5 4.5" />
    </svg>
  );
}

/** Haut de l'accueil : titre, gros bouton « Où aller ? » (ouvre la recherche de la carte) et accès direct à la carte. */
export function EnteteAccueil() {
  return (
    <header className="mb-6">
      <h1 className="text-2xl font-semibold md:text-3xl">Mes trajets</h1>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <Link
          href={LIEN_RECHERCHE}
          className="flex min-h-14 flex-1 items-center gap-3 rounded-2xl border border-ligne bg-surface px-4 text-lg font-medium text-encre no-underline shadow-md transition-colors hover:border-accent-700/45"
        >
          <span className="text-accent-700">
            <Loupe />
          </span>
          Où aller ?
        </Link>
        <Link href={LIEN_CARTE} className={classesBouton({ variante: "secondaire", taille: "lg" })}>
          <Icone nom="couches" />
          Ouvrir la carte
        </Link>
      </div>
    </header>
  );
}

/** Squelette statique pendant la lecture de la base (rien ne clignote). */
export function SqueletteAccueil() {
  const bloc = "border border-ligne bg-creux/60";
  return (
    <div aria-busy="true">
      <p className="sr-only">Lecture des trajets…</p>
      <div className={GRILLE_STATS}>
        {["a", "b", "c", "d"].map((k) => (
          <div key={k} className={`${bloc} h-[4.75rem] rounded-xl`} />
        ))}
      </div>
      <div className={`mt-8 ${GRILLE_HISTORIQUE}`}>
        {["a", "b", "c"].map((k) => (
          <div key={k} className={`${bloc} h-[27rem] rounded-[1.125rem]`} />
        ))}
      </div>
    </div>
  );
}
