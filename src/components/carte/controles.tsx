"use client";

import { useState } from "react";
import { Icone } from "@/components/ui/icones";
import { COUCHES, FONDS, type Couche, type Fond } from "./couches";

/** Boîtes flottantes de 48 px façon Bertillon (14 px, filet fin, ombre douce) ; pressées en teinte d'accent bordée. */
const ROND =
  "flex size-12 items-center justify-center rounded-xl border border-ligne bg-surface/96 text-encre shadow-md backdrop-blur-xl transition-colors hover:border-accent-700/35 disabled:opacity-45 aria-pressed:border-accent-700/45 aria-pressed:bg-accent-50 aria-pressed:text-accent-900";
const CHOIX =
  "inline-flex min-h-11 items-center rounded-full border border-ligne bg-surface px-3.5 text-base font-medium text-encre-2 transition-colors hover:text-encre aria-pressed:border-accent-700/45 aria-pressed:bg-accent-50 aria-pressed:font-semibold aria-pressed:text-accent-900";
/** Boutons du groupe de zoom : la base des boutons (fond, rayon) est neutralisée ; contour de focus en dedans, sinon le groupe le rogne. */
const ZOOM = "grid size-12 place-items-center rounded-none bg-transparent transition-colors hover:bg-creux focus-visible:outline-offset-[-3px]";

export type ProprietesControles = {
  fond: Fond;
  surFond: (f: Fond) => void;
  /** Couches météo proposées seulement si la carte affiche la météo. */
  meteo: boolean;
  couche: Couche;
  surCouche: (c: Couche) => void;
  zones: boolean;
  surZones: (z: boolean) => void;
  surZoom: (sens: 1 | -1) => void;
  surLocaliser?: () => void;
  localisationEnCours?: boolean;
  plein: boolean;
  surPlein: (p: boolean) => void;
};

function MenuCouches(p: Readonly<ProprietesControles>) {
  return (
    <div className="w-72 space-y-4 rounded-2xl border border-ligne bg-surface p-4 text-encre shadow-xl">
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-encre-2">Fond de carte</legend>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(FONDS) as Fond[]).map((f) => (
            <button key={f} type="button" aria-pressed={p.fond === f} className={CHOIX} onClick={() => p.surFond(f)}>
              {FONDS[f].nom}
            </button>
          ))}
        </div>
      </fieldset>
      {p.meteo && (
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-encre-2">Météo en direct</legend>
          <div className="flex flex-wrap gap-2">
            {COUCHES.map((c) => (
              <button key={c.id} type="button" aria-pressed={p.couche === c.id} className={CHOIX} onClick={() => p.surCouche(c.id)}>
                {c.nom}
              </button>
            ))}
          </div>
          <label className="mt-1 flex min-h-11 items-center gap-3 text-base font-medium">
            <input type="checkbox" className="size-5" checked={p.zones} onChange={(e) => p.surZones(e.target.checked)} />
            Zones de chaleur
          </label>
        </fieldset>
      )}
    </div>
  );
}

/** Contrôles flottants façon application de cartes : couches, plein écran, position, zoom. */
export function ControlesCarte(p: Readonly<ProprietesControles>) {
  const [menu, setMenu] = useState(false);
  return (
    <div className="pointer-events-none absolute right-3 top-[var(--haut-controles,2.5rem)] z-[1000] flex flex-col items-end gap-2 md:top-[var(--haut-controles,0.75rem)]">
      <div className="pointer-events-auto relative">
        {/* Le menu s'ouvre à gauche du bouton sans repousser les autres contrôles. */}
        {menu && (
          <div className="absolute right-full top-0 mr-3">
            <MenuCouches {...p} />
          </div>
        )}
        <button type="button" className={ROND} aria-label="Couches de la carte" aria-expanded={menu} onClick={() => setMenu(!menu)}>
          <Icone nom="couches" taille={22} />
        </button>
      </div>
      <button type="button" className={`${ROND} pointer-events-auto`} aria-pressed={p.plein} onClick={() => p.surPlein(!p.plein)}>
        <Icone nom={p.plein ? "reduire" : "plein-ecran"} taille={22} />
        <span className="sr-only">{p.plein ? "Quitter le plein écran" : "Plein écran"}</span>
      </button>
      {p.surLocaliser && (
        <button
          type="button"
          className={`${ROND} pointer-events-auto text-accent-700`}
          aria-label="Me localiser"
          aria-busy={p.localisationEnCours || undefined}
          disabled={p.localisationEnCours}
          onClick={p.surLocaliser}
        >
          <Icone nom="localiser" taille={22} />
        </button>
      )}
      {/* Sur mobile on zoome avec deux doigts : les boutons laissent la place au panneau. */}
      <div className="pointer-events-auto hidden flex-col overflow-hidden rounded-xl border border-ligne bg-surface/96 text-encre shadow-md backdrop-blur-xl md:flex">
        <button type="button" className={ZOOM} aria-label="Zoomer" onClick={() => p.surZoom(1)}>
          <Icone nom="plus" />
        </button>
        <button type="button" className={`${ZOOM} border-t border-ligne`} aria-label="Dézoomer" onClick={() => p.surZoom(-1)}>
          <Icone nom="moins" />
        </button>
      </div>
    </div>
  );
}
