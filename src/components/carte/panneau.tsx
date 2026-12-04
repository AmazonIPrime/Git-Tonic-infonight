"use client";

import { useRef, useState, type ReactNode } from "react";
import { cx } from "@/components/ui/classes";
import { gesteAbouti, useGeste } from "@/components/ui/geste";
import { Icone } from "@/components/ui/icones";
import { grandEcran } from "./affichage";

/** Hauteur de la feuille fermée (une ligne) : réserve par défaut du bas de la carte sur téléphone. */
export const HAUTEUR_FEUILLE_FERMEE = "4.5rem";

/** Course (px) du doigt au-delà de laquelle la feuille change d'état. */
const SEUIL_BASCULE = 56;

/**
 * Panneau d'infos posé sur la carte : feuille en bas de l'écran sur téléphone, fermée en une ligne au départ
 * pour laisser la carte au pouce ; panneau latéral ouvert sur grand écran.
 * On la monte ou la descend au doigt (l'en-tête suit le doigt, puis s'accroche en haut ou en bas) ; le bouton de l'en-tête
 * fait la même chose au toucher, au clavier et à la souris. Le contenu n'est monté que feuille ouverte, et pendant un
 * glissement ou son accroche (il doit suivre le doigt) ; fermée, la feuille n'est que son en-tête.
 */
export function Panneau({ titre, resume, ouvrirSur, children }: Readonly<{ titre: string; resume: ReactNode; ouvrirSur?: string | number | null; children: ReactNode }>) {
  // Ouvert d'emblée sur grand écran, ou quand la page le demande dès l'ouverture (trajet chargé depuis l'accueil).
  const [ouvert, setOuvert] = useState(() => grandEcran() || (ouvrirSur !== undefined && ouvrirSur !== null));
  // Une nouvelle valeur (itinéraire calculé, trajet chargé) ouvre la feuille : ajustement pendant le rendu.
  const [declencheur, setDeclencheur] = useState(ouvrirSur);
  if (ouvrirSur !== declencheur) {
    setDeclencheur(ouvrirSur);
    if (ouvrirSur !== undefined && ouvrirSur !== null) setOuvert(true);
  }
  const feuille = useRef<HTMLElement>(null);
  const enTete = useRef<HTMLButtonElement>(null);
  /** Décalage vertical (px) de la feuille sous le doigt, 0 = feuille ouverte ; null au repos. */
  const [decalage, setDecalage] = useState<number | null>(null);
  /** Contenu gardé monté pendant un glissement et l'animation d'accroche qui suit, même feuille fermée. */
  const [retenu, setRetenu] = useState(false);
  /** Descente totale (px) de la feuille fermée par rapport à la feuille ouverte, mesurée au début du geste. */
  const course = useRef(0);

  const geste = useGeste({
    reconnait: (dx, dy) => {
      const f = feuille.current;
      const e = enTete.current;
      // Grand écran : panneau latéral fixe, pas de feuille à tirer.
      if (!f || !e || grandEcran() || Math.abs(dy) <= Math.abs(dx)) return false;
      // Ouverte : seule la descente est un geste ; fermée : seule la montée.
      if (ouvert ? dy <= 0 : dy >= 0) return false;
      course.current = 0;
      setRetenu(true);
      return true;
    },
    suivi: (_dx, dy) => {
      const f = feuille.current;
      const e = enTete.current;
      // Feuille fermée : le contenu se monte au premier mouvement, la course se mesure dès qu'il est là.
      if (course.current === 0 && f && e) course.current = Math.max(0, f.offsetHeight - e.offsetHeight);
      if (course.current > 0) setDecalage(Math.min(course.current, Math.max(0, (ouvert ? 0 : course.current) + dy)));
    },
    fin: (_dx, dy, _vx, vy) => {
      const vers = ouvert ? dy : -dy;
      if (gesteAbouti(vers, ouvert ? vy : -vy, Math.min(SEUIL_BASCULE, course.current / 2))) setOuvert(!ouvert);
      setDecalage(null);
    },
    annule: () => setDecalage(null),
  });

  return (
    <section
      ref={feuille}
      data-obstacle-carte=""
      aria-label={titre}
      onTransitionEnd={(e) => {
        // Accroche terminée : le contenu d'une feuille fermée se démonte.
        if (e.target === e.currentTarget && e.propertyName === "translate") setRetenu(false);
      }}
      style={decalage === null ? undefined : { translate: `0 ${decalage}px`, transition: "none" }}
      className={cx(
        "absolute inset-x-2 bottom-[max(0.5rem,env(safe-area-inset-bottom))] z-30 flex max-h-[min(65dvh,calc(100%-5rem))] flex-col rounded-3xl border border-ligne bg-surface text-encre shadow-xl",
        "transition-[translate] duration-250 ease-out",
        "md:inset-x-auto md:left-3 md:top-[var(--haut-panneau,0.75rem)] md:w-96 md:translate-y-0 md:rounded-2xl",
        // Fermée sur téléphone : descendue jusqu'à ne montrer que l'en-tête (min-h-14 = 3,5 rem). Grand écran : panneau latéral, contenu replié.
        ouvert ? "md:bottom-3 md:max-h-none" : "translate-y-[calc(100%-3.5rem)] md:bottom-auto",
      )}
    >
      {/* En-tête d'une ligne, toute la largeur : la base des boutons (fond, rayon, survol) est neutralisée. */}
      <button
        ref={enTete}
        type="button"
        aria-expanded={ouvert}
        onClick={() => {
          // Le relâchement d'un glissement déclenche un clic : il ne doit pas rebasculer la feuille.
          if (!geste.unGesteVientDeFinir()) setOuvert(!ouvert);
        }}
        {...geste.poignees}
        className="relative flex min-h-14 w-full shrink-0 touch-none items-center gap-3 rounded-t-3xl rounded-b-none bg-transparent px-4 py-2 text-left font-normal hover:bg-transparent focus-visible:outline-offset-[-2px] md:rounded-t-2xl"
      >
        {/* Poignée : la feuille s'ouvre d'un toucher sur toute la ligne, ou se tire au doigt. */}
        <span aria-hidden="true" className="absolute top-1.5 left-1/2 h-1 w-9 -translate-x-1/2 rounded-full bg-ligne-forte/60 md:hidden" />
        <span className="flex min-w-0 flex-1 items-baseline gap-2">
          <span className="shrink-0 text-base font-semibold tracking-[-0.01em]">{titre}</span>
          <span className="truncate text-sm text-encre-3">{resume}</span>
        </span>
        <span className="sr-only">{ouvert ? "Réduire" : "Ouvrir"}</span>
        <Icone nom="chevron-bas" taille={20} className={cx("shrink-0 text-encre-2 transition-transform duration-200", !ouvert && "rotate-180")} />
      </button>
      {(ouvert || retenu) && (
        <div
          inert={!ouvert}
          className={cx(
            "min-h-0 space-y-3 overflow-y-auto overscroll-contain border-t border-ligne px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]",
            !ouvert && "md:hidden",
          )}
        >
          {children}
        </div>
      )}
    </section>
  );
}
