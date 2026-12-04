"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { flushSync } from "react-dom";
import { ACCUEIL, CARTE, CHANTIERS, routeCourante, type EntreeNavigation } from "@/components/navigation";
import { cx } from "./classes";
import { gesteAbouti, useGeste } from "./geste";
import { Icone } from "./icones";
import { BoutonTheme } from "./theme";

/** Ressort doux (dépassement de 3,5 % vers 60 %), échantillonné pour linear() : la boîte « pousse » depuis le bouton. */
const RESSORT =
  "open:ease-[linear(0,0.02_4%,0.08_8%,0.18_12%,0.32_17%,0.5_23%,0.68_30%,0.83_37%,0.94_45%,1.01_53%,1.035_61%,1.03_70%,1.015_80%,1.004_90%,1)]";

const PANNEAU = [
  // Le dialog natif occupe tout l'écran par défaut (inset 0, marge auto) : on le remet en boîte ancrée en haut à droite.
  // top et right exacts sont posés à l'ouverture (sous le bouton, bord droit aligné) ; ces valeurs ne servent que de repli.
  "fixed inset-auto top-[calc(var(--hauteur-barre)+0.25rem)] right-[max(0.75rem,env(safe-area-inset-right))] m-0 p-1.5",
  "w-[min(17.5rem,calc(100vw-4.5rem))] max-w-none max-h-[calc(100dvh-5rem)] overflow-y-auto overscroll-contain",
  "rounded-2xl border border-ligne bg-surface text-encre shadow-lg backdrop:bg-transparent",
  // Fermeture : courte et nette (valeurs de l'état fermé). Ouverture : ressort de 280 ms depuis le coin du bouton.
  "origin-top-right opacity-0 scale-96 -translate-y-1 transition-[opacity,scale,translate,overlay,display] transition-discrete duration-160 ease-in",
  `open:opacity-100 open:scale-100 open:translate-y-0 open:duration-280 ${RESSORT}`,
  "starting:open:opacity-0 starting:open:scale-92 starting:open:-translate-y-1",
].join(" ");

/**
 * Rangée sobre de 46 px : icône neutre et titre ; la page courante est posée sur le fond creux (un cran plus clair en
 * sombre, où creux et surface se confondent). Chiffres proportionnels : le tabular-nums du body élargit le trait d'union
 * d'Inter (« Télé - assistance »).
 */
const RANGEE =
  "flex min-h-11.5 w-full items-center gap-3 rounded-[0.625rem] px-3 text-base font-medium text-encre no-underline normal-nums transition-colors hover:bg-creux focus-visible:outline-offset-[-2px] aria-[current=page]:bg-creux aria-[current=page]:font-semibold [.sombre_&]:aria-[current=page]:bg-ligne";
/**
 * Entrées en cascade (fondu + 4 px), rejouée à chaque ouverture : le dialog repasse par display: none à la fermeture.
 * Départ à 20 ms, 14 ms d'écart, 180 ms chacune : la dernière rangée arrive vers 330 ms, peu après la boîte (280 ms).
 */
const CASCADE =
  "transition-[opacity,translate] delay-[calc(20ms+var(--rang)*14ms)] duration-180 ease-out motion-reduce:delay-0 starting:in-open:opacity-0 starting:in-open:-translate-y-1";
/**
 * Burger vers croix en deux temps, sans passer par un chevron : à l'ouverture, les traits se rejoignent au centre
 * (le trait du milieu s'efface) puis pivotent ; à la fermeture, ils se redressent puis s'écartent. Délais dans l'ordre
 * des propriétés : translate, rotate, scale, opacity.
 */
const TRAIT =
  "absolute left-0 h-[1.5px] w-full rounded-full bg-current transition-[translate,rotate,scale,opacity] duration-130 ease-(--ease-sortie) [transition-delay:120ms,0ms,120ms,120ms] group-aria-expanded:[transition-delay:0ms,120ms,0ms,0ms] motion-reduce:delay-0!";
const FILET = "mx-3 my-1.5 border-ligne";

/** Distance (px) au-delà de laquelle un glissement ferme le menu, ou l'ouvre depuis le bord droit. */
const SEUIL_GLISSEMENT = 56;
const SEUIL_OUVERTURE = 40;
type SensFermeture = "haut" | "droite";

/** Rang dans la cascade (décalage de 22 ms par entrée, annulé si l'animation est réduite). */
function retard(i: number): CSSProperties {
  return { "--rang": i } as CSSProperties;
}

function Rangee({ entree, courante, rang, surChoix }: Readonly<{ entree: EntreeNavigation; courante: string | undefined; rang: number; surChoix: () => void }>) {
  const actif = courante === entree.href;
  return (
    <li className={CASCADE} style={retard(rang)}>
      <Link href={entree.href} onClick={surChoix} aria-current={actif ? "page" : undefined} className={cx("group", RANGEE)}>
        <Icone nom={entree.icone} taille={18} className="text-encre-3 group-aria-[current=page]:text-encre" />
        <span className="min-w-0 flex-1 truncate">{entree.titre}</span>
      </Link>
    </li>
  );
}

/**
 * Menu burger : bouton carré toujours visible (ses trois traits deviennent une croix) et boîte flottante ancrée sous lui,
 * en haut à droite, plus décollée du bord gauche que du droit. Dialog natif : couche supérieure (au-dessus des contrôles
 * de la carte), Échap, focus gardé dedans puis rendu au bouton ; le fond reste transparent, un clic dehors ferme.
 * `iconeSeule` : en-tête flottant de la carte, bouton de 48 px aligné sur ses voisins (44 px dans la barre).
 */
export function MenuRapide({ iconeSeule = false }: Readonly<{ iconeSeule?: boolean }>) {
  const ref = useRef<HTMLDialogElement>(null);
  const declencheur = useRef<HTMLButtonElement>(null);
  const [ouvert, setOuvert] = useState(false);
  const [ancre, setAncre] = useState<CSSProperties>();
  /** Déplacement de la boîte sous le doigt pendant un glissement de fermeture (`suit` : le doigt est encore posé) ; null au repos. */
  const [glisse, setGlisse] = useState<{ x: number; y: number; suit: boolean } | null>(null);
  /** La boîte défile : elle garde alors le défilement vertical du doigt, seul le glissement vers la droite la ferme. */
  const [defile, setDefile] = useState(false);
  const sens = useRef<SensFermeture>("droite");
  const chemin = usePathname();
  /** Page courante : accueil, carte ou route de chantier (ou sous-route) ; aucune sur une page inconnue (404). */
  const courante = routeCourante(chemin);

  // Une navigation ferme le menu : opération DOM, l'état suit via onClose.
  useEffect(() => {
    const d = ref.current;
    if (d?.open) d.close();
  }, [chemin]);

  /**
   * Boîte sous le bouton, bord droit aligné sur lui (barre : 16 px du bord ; carte : 12 px et zone sûre). Le bord droit
   * du bloc conteneur de la boîte est lu sur la boîte affichée (bord droit + right calculé) : sur ordinateur, la gouttière
   * stable de défilement (scrollbar-gutter de <html>) le décale de clientWidth. Boîte pas encore mise en page : clientWidth.
   */
  function mesurer(): CSSProperties | undefined {
    const b = declencheur.current?.getBoundingClientRect();
    if (!b || b.width === 0) return undefined;
    const d = ref.current;
    const boite = d?.getBoundingClientRect();
    const bordDroit =
      d && boite && boite.width > 0
        ? boite.right + (Number.parseFloat(getComputedStyle(d).right) || 0)
        : document.documentElement.clientWidth;
    return { top: `${Math.round(b.bottom + 8)}px`, right: `${Math.round(bordDroit - b.right)}px` };
  }

  // Rotation du téléphone ou fenêtre redimensionnée : la boîte suit le bouton.
  useEffect(() => {
    if (!ouvert) return;
    const suivre = () => setAncre(mesurer());
    window.addEventListener("resize", suivre);
    return () => window.removeEventListener("resize", suivre);
  }, [ouvert]);

  function fermer() {
    if (ref.current?.open) ref.current.close();
  }

  // Fermeture au glissement : vers le haut ou vers la droite, la boîte suit le doigt puis part ou revient.
  const fermeture = useGeste({
    reconnait: (dx, dy) => {
      if (Math.abs(dx) > Math.abs(dy)) sens.current = "droite";
      else sens.current = "haut";
      return sens.current === "droite" ? dx > 0 : dy < 0;
    },
    suivi: (dx, dy) => setGlisse(sens.current === "droite" ? { x: Math.max(0, dx), y: 0, suit: true } : { x: 0, y: Math.min(0, dy), suit: true }),
    fin: (dx, dy, vx, vy) => {
      const droite = sens.current === "droite";
      if (gesteAbouti(droite ? dx : -dy, droite ? vx : -vy, SEUIL_GLISSEMENT)) {
        // La boîte part du point où le doigt l'a laissée : le fondu de fermeture se joue à cet endroit.
        setGlisse((g) => g && { ...g, suit: false });
        fermer();
      } else setGlisse(null);
    },
    annule: () => setGlisse(null),
  });

  // Ouverture au glissement depuis le bord droit de l'écran (téléphone) : vers la gauche.
  const ouverture = useGeste({
    reconnait: (dx, dy) => dx < 0 && Math.abs(dx) > Math.abs(dy),
    suivi: () => undefined,
    fin: (dx, _dy, vx) => {
      if (gesteAbouti(-dx, -vx, SEUIL_OUVERTURE)) ouvrir();
    },
    annule: () => undefined,
  });

  function ouvrir() {
    const d = ref.current;
    if (!d) return;
    // Remise en place avant l'affichage (boîte encore cachée) : l'ouverture ne part pas d'un glissement précédent.
    flushSync(() => setGlisse(null));
    d.showModal();
    // Mesure après showModal : la boîte est mise en page, son bloc conteneur est connu (origine en haut à droite :
    // l'échelle de départ ne déplace pas son bord droit).
    setAncre(mesurer());
    setDefile(d.scrollHeight > d.clientHeight);
    setOuvert(true);
    d.querySelector<HTMLElement>("a")?.focus();
  }

  return (
    <>
      <button
        ref={declencheur}
        type="button"
        aria-expanded={ouvert}
        aria-controls="menu-rapide"
        aria-label={ouvert ? "Fermer le menu" : "Ouvrir le menu"}
        onClick={ouvert ? fermer : ouvrir}
        className={cx(
          "group grid place-items-center rounded-lg border border-ligne bg-surface text-encre shadow-md transition-colors hover:bg-creux",
          iconeSeule ? "size-12" : "size-11",
        )}
      >
        {/* Trois traits de 1,5 px espacés de 6 px : celui du milieu s'efface, les deux autres se rejoignent puis pivotent en croix. */}
        <span aria-hidden="true" className="relative block h-[13.5px] w-[18px]">
          {[
            "top-0 group-aria-expanded:translate-y-1.5 group-aria-expanded:rotate-45",
            "top-1.5 group-aria-expanded:scale-x-0 group-aria-expanded:opacity-0",
            "top-3 group-aria-expanded:-translate-y-1.5 group-aria-expanded:-rotate-45",
          ].map((t) => (
            <span key={t} className={cx(TRAIT, t)} />
          ))}
        </span>
      </button>
      <dialog
        id="menu-rapide"
        ref={ref}
        aria-label="Menu"
        onClose={() => {
          setOuvert(false);
          declencheur.current?.focus();
        }}
        onClick={(e) => {
          // Fond transparent du dialog modal (tout ce qui est hors de la boîte) : le clic ferme.
          if (e.target === e.currentTarget) {
            const r = e.currentTarget.getBoundingClientRect();
            const dedans = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
            if (!dedans || r.width === 0) fermer();
          }
        }}
        style={{
          ...ancre,
          ...(glisse && { translate: `${glisse.x}px ${glisse.y}px`, ...(glisse.suit && { transition: "none" }) }),
        }}
        className={cx(PANNEAU, defile ? "touch-pan-y" : "touch-none")}
        {...fermeture.poignees}
      >
        <nav aria-label="Navigation principale">
          <ul>
            <Rangee entree={ACCUEIL} courante={courante} rang={0} surChoix={fermer} />
            <Rangee entree={CARTE} courante={courante} rang={1} surChoix={fermer} />
          </ul>
          <hr className={cx(FILET, CASCADE)} style={retard(2)} />
          <ul>
            {CHANTIERS.map((c, i) => (
              <Rangee key={c.href} entree={c} courante={courante} rang={i + 2} surChoix={fermer} />
            ))}
          </ul>
        </nav>
        <hr className={cx(FILET, CASCADE)} style={retard(CHANTIERS.length + 2)} />
        <div className={CASCADE} style={retard(CHANTIERS.length + 3)}>
          <BoutonTheme />
        </div>
      </dialog>
      {/* Bord droit de l'écran, sous la barre : un glissement vers la gauche ouvre le menu (téléphone seulement). */}
      {!ouvert && (
        <div
          aria-hidden="true"
          data-testid="bord-menu"
          className="fixed top-(--hauteur-barre) right-0 bottom-0 z-45 w-3 touch-pan-y md:hidden"
          {...ouverture.poignees}
        />
      )}
    </>
  );
}
