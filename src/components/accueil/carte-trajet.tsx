"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react";
import { cx } from "@/components/ui/classes";
import { Icone } from "@/components/ui/icones";
import { ApercuTrajet } from "./apercu-trajet";
import { lienGps } from "./constantes";
import styles from "./carte-trajet.module.css";
import type { VueTrajet } from "./vue";

function dansRectangle(element: Element | null, x: number, y: number): boolean {
  if (!element) return false;
  const r = element.getBoundingClientRect();
  return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
}

/**
 * Carte d'un trajet enregistré (historique de l'accueil), façon « morph » : voir carte-trajet.module.css.
 * Un seul lien, étiré sur toute la carte ; la pilule « Lancer le GPS » en est l'étiquette visible.
 * Ouverture : survol (souris), focus (clavier), ou premier toucher hors de la pilule (téléphone) ; Entrée suit le lien.
 */
export function CarteTrajet({ trajet }: Readonly<{ trajet: VueTrajet }>) {
  const [survol, setSurvol] = useState(false);
  const [focus, setFocus] = useState(false);
  const [touche, setTouche] = useState(false);
  const ouvert = survol || focus || touche;
  const racine = useRef<HTMLElement>(null);
  const pilule = useRef<HTMLSpanElement>(null);
  /** Type du dernier pointeur et état de la carte AU MOMENT de l'appui (le focus arrive avant le clic). */
  const appui = useRef({ tactile: false, etaitOuvert: false });

  // Carte ouverte au toucher : un appui ailleurs la referme.
  useEffect(() => {
    if (!touche) return;
    const fermer = (e: globalThis.PointerEvent) => {
      if (!racine.current?.contains(e.target as Node)) setTouche(false);
    };
    document.addEventListener("pointerdown", fermer);
    return () => document.removeEventListener("pointerdown", fermer);
  }, [touche]);

  const surAppui = (e: PointerEvent) => {
    appui.current = { tactile: e.pointerType === "touch", etaitOuvert: ouvert };
  };
  const surSouris = (dedans: boolean) => (e: PointerEvent) => {
    if (e.pointerType !== "touch") setSurvol(dedans);
  };
  const surClic = (e: MouseEvent<HTMLAnchorElement>) => {
    const { tactile, etaitOuvert } = appui.current;
    appui.current = { tactile: false, etaitOuvert: false };
    if (!tactile || etaitOuvert || dansRectangle(pilule.current, e.clientX, e.clientY)) return;
    // Premier toucher sur la carte fermée : on l'ouvre au lieu de partir ; la pilule, elle, lance le GPS.
    e.preventDefault();
    setTouche(true);
  };

  return (
    <article
      ref={racine}
      data-ouvert={ouvert}
      onPointerDown={surAppui}
      onPointerEnter={surSouris(true)}
      onPointerLeave={surSouris(false)}
      className={cx(styles.carte, "relative overflow-hidden rounded-2xl border border-ligne bg-surface shadow-[0_28px_60px_-24px_rgb(11_12_15/0.32)]")}
    >
      <ApercuTrajet points={trajet.points} className={styles.image} />
      <div aria-hidden="true" className={cx(styles.voile, "pointer-events-none absolute inset-0")} />

      <div className={cx(styles.entete, "absolute inset-x-4")}>
        <h3 className="truncate text-[1.5625rem] leading-[1.2] font-medium tracking-[-0.02em]">{trajet.nom}</h3>
        <div className="mt-1 flex min-h-11 items-center justify-between gap-3">
          <p className={cx(styles.sousTitre, "min-w-0 truncate text-sm")}>{trajet.sousTitre}</p>
          <span ref={pilule} aria-hidden="true" className={cx(styles.pilule, "inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold")}>
            <Icone nom="localiser" taille={16} />
            Lancer le GPS
          </span>
        </div>
      </div>

      <p className={cx(styles.resume, "absolute inset-x-4 line-clamp-3 text-[0.875rem] leading-[1.4]")}>{trajet.resume}</p>

      <dl className={cx(styles.stats, "absolute inset-x-4 bottom-4 flex")}>
        {trajet.stats.map((s) => (
          <div key={s.libelle} className="flex min-w-0 flex-col-reverse px-2.5 whitespace-nowrap first:pl-0 last:pr-0">
            <dt className={cx(styles.libelle, "truncate text-[0.75rem] leading-[1.4] text-inherit")}>{s.libelle}</dt>
            <dd className="truncate text-[1.03rem] leading-[1.3] font-semibold">{s.valeur}</dd>
          </div>
        ))}
      </dl>

      {/* Le lien couvre toute la carte (au-dessus du texte) ; son nom accessible cite le trajet. */}
      <Link
        href={lienGps(trajet.id)}
        onClick={surClic}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        className="absolute inset-0 z-[1] rounded-2xl focus-visible:outline-offset-[-3px]"
      >
        <span className="sr-only">Lancer le GPS : {trajet.nom}</span>
      </Link>
    </article>
  );
}
