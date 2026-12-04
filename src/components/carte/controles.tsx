"use client";

import { useState } from "react";
import { Icone } from "@/components/ui/icones";
import { COUCHES, FONDS, type Couche, type Fond } from "./couches";

/** Boutons ronds de 48 px façon Bertillon (filet fin, ombre douce) ; pressés en teinte d'accent bordée. */
const ROND =
  "pointer-events-auto flex size-12 items-center justify-center rounded-full border border-ligne bg-surface text-encre shadow-md transition-colors hover:border-accent-700/35 disabled:opacity-45 aria-pressed:border-accent-700/45 aria-pressed:bg-accent-50 aria-pressed:text-accent-900";
const CHOIX =
  "inline-flex min-h-11 items-center rounded-full border border-ligne bg-surface px-3.5 text-base font-medium text-encre-2 transition-colors hover:text-encre aria-pressed:border-accent-700/45 aria-pressed:bg-accent-50 aria-pressed:font-semibold aria-pressed:text-accent-900";
/** Boutons du groupe de zoom : la base des boutons (fond, rayon) est neutralisée ; contour de focus en dedans, sinon le groupe le rogne. */
const ZOOM = "grid size-12 place-items-center rounded-none bg-transparent transition-colors hover:bg-creux focus-visible:outline-offset-[-3px]";

export type ProprietesControles = {
  /** « mobiles » : couches et position seulement ; « complets » : zoom et plein écran en plus, sur grand écran. */
  mode: "complets" | "mobiles";
  fond: Fond;
  surFond: (f: Fond) => void;
  /** Couches météo proposées seulement si la carte affiche la météo. */
  meteo: boolean;
  couche: Couche;
  surCouche: (c: Couche) => void;
  zones: boolean;
  surZones: (z: boolean) => void;
  surZoom: (sens: 1 | -1) => void;
  plein: boolean;
  surPlein: (p: boolean) => void;
  surLocaliser?: () => void;
  localisationEnCours?: boolean;
  /** Suivi de la position : le bouton bascule le suivi au lieu d'un simple relevé. */
  suivre?: boolean;
  surSuivi?: (suivre: boolean) => void;
};

function Choix<T extends string>({ titre, options, valeur, surChoix }: Readonly<{ titre: string; options: readonly { id: T; nom: string }[]; valeur: T; surChoix: (v: T) => void }>) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium text-encre-2">{titre}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button key={o.id} type="button" aria-pressed={valeur === o.id} className={CHOIX} onClick={() => surChoix(o.id)}>
            {o.nom}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

const OPTIONS_FONDS = (Object.keys(FONDS) as Fond[]).map((id) => ({ id, nom: FONDS[id].nom }));

function MenuCouches(p: Readonly<ProprietesControles>) {
  return (
    <div className="w-[min(18rem,calc(100vw-1.5rem))] space-y-4 rounded-3xl border border-ligne bg-surface p-4 text-encre shadow-xl">
      <Choix titre="Fond de carte" options={OPTIONS_FONDS} valeur={p.fond} surChoix={p.surFond} />
      {p.meteo && (
        <>
          <Choix titre="Météo en direct" options={COUCHES} valeur={p.couche} surChoix={p.surCouche} />
          <label className="flex min-h-11 items-center gap-3 text-base font-medium">
            <input type="checkbox" className="size-5" checked={p.zones} onChange={(e) => p.surZones(e.target.checked)} />
            Zones de chaleur
          </label>
        </>
      )}
    </div>
  );
}

/** Bouton de position : bascule le suivi s'il est proposé, sinon relève la position une fois (« Me localiser »). */
function BoutonPosition(p: Readonly<ProprietesControles>) {
  const { surSuivi, surLocaliser, suivre = false } = p;
  if (surSuivi) {
    return (
      <button
        type="button"
        className={`${ROND} text-accent-700`}
        aria-label="Suivre ma position"
        aria-pressed={suivre}
        onClick={() => {
          surSuivi(!suivre);
          if (!suivre) surLocaliser?.();
        }}
      >
        <Icone nom="localiser" taille={22} />
      </button>
    );
  }
  if (!surLocaliser) return null;
  return (
    <button
      type="button"
      className={`${ROND} text-accent-700`}
      aria-label="Me localiser"
      aria-busy={p.localisationEnCours || undefined}
      disabled={p.localisationEnCours}
      onClick={surLocaliser}
    >
      <Icone nom="localiser" taille={22} />
    </button>
  );
}

/**
 * Contrôles flottants, en bas à droite à portée de pouce, au-dessus de la feuille (--decalage-bas).
 * Sur téléphone, on zoome en pinçant : ni zoom ni plein écran.
 */
export function ControlesCarte(p: Readonly<ProprietesControles>) {
  const [menu, setMenu] = useState(false);
  return (
    <div data-obstacle-carte="" className="pointer-events-none absolute right-3 bottom-[calc(var(--decalage-bas,0px)+0.75rem)] z-20 flex flex-col items-end gap-2">
      {p.mode === "complets" && (
        <div className="hidden flex-col items-end gap-2 md:flex">
          <button type="button" className={ROND} aria-pressed={p.plein} onClick={() => p.surPlein(!p.plein)}>
            <Icone nom={p.plein ? "reduire" : "plein-ecran"} taille={22} />
            <span className="sr-only">{p.plein ? "Quitter le plein écran" : "Plein écran"}</span>
          </button>
          <div className="pointer-events-auto flex flex-col overflow-hidden rounded-full border border-ligne bg-surface text-encre shadow-md">
            <button type="button" className={ZOOM} aria-label="Zoomer" onClick={() => p.surZoom(1)}>
              <Icone nom="plus" />
            </button>
            <button type="button" className={`${ZOOM} border-t border-ligne`} aria-label="Dézoomer" onClick={() => p.surZoom(-1)}>
              <Icone nom="moins" />
            </button>
          </div>
        </div>
      )}
      <div className="relative">
        {/* Le menu s'ouvre au-dessus du bouton, aligné à droite : il tient sur un écran de 360 px. */}
        {menu && (
          <div className="pointer-events-auto absolute right-0 bottom-full mb-2">
            <MenuCouches {...p} />
          </div>
        )}
        <button type="button" className={ROND} aria-label="Couches de la carte" aria-expanded={menu} onClick={() => setMenu(!menu)}>
          <Icone nom="couches" taille={22} />
        </button>
      </div>
      <BoutonPosition {...p} />
    </div>
  );
}
