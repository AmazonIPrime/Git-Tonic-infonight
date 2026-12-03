"use client";

import { useState } from "react";
import { COUCHES, FONDS, type Couche, type Fond } from "./couches";

/** Boutons flottants ronds et ombrés façon Google Maps, aux couleurs du thème. */
const ROND = "flex h-12 w-12 md:h-14 md:w-14 items-center justify-center rounded-full border bg-background text-2xl font-bold text-foreground shadow-lg disabled:opacity-60";
const CHOIX = "rounded-lg border-2 px-3 py-2 text-base font-bold";
const actif = (oui: boolean) => (oui ? "border-blue-700 text-blue-700 underline" : "bg-background text-foreground");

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

function IconeCouches() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M12 3 2 8l10 5 10-5-10-5Z" />
      <path d="m2 13 10 5 10-5" />
    </svg>
  );
}

function IconeLocaliser() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
    </svg>
  );
}

function MenuCouches(p: Readonly<ProprietesControles>) {
  return (
    <div className="w-72 space-y-3 rounded-2xl border bg-background p-4 text-foreground shadow-xl">
      <fieldset>
        <legend className="mb-2 font-bold">Fond de carte</legend>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(FONDS) as Fond[]).map((f) => (
            <button key={f} type="button" aria-pressed={p.fond === f} className={`${CHOIX} ${actif(p.fond === f)}`} onClick={() => p.surFond(f)}>
              {FONDS[f].nom}
            </button>
          ))}
        </div>
      </fieldset>
      {p.meteo && (
        <fieldset>
          <legend className="mb-2 font-bold">Météo en direct</legend>
          <div className="flex flex-wrap gap-2">
            {COUCHES.map((c) => (
              <button key={c.id} type="button" aria-pressed={p.couche === c.id} className={`${CHOIX} ${actif(p.couche === c.id)}`} onClick={() => p.surCouche(c.id)}>
                {c.nom}
              </button>
            ))}
          </div>
          <label className="mt-3 flex items-center gap-3 text-base font-bold">
            <input type="checkbox" className="h-6 w-6" checked={p.zones} onChange={(e) => p.surZones(e.target.checked)} />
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
    <div className="pointer-events-none absolute right-3 top-10 z-[1000] md:top-3 flex flex-col items-end gap-3">
      <div className="pointer-events-auto relative">
        {/* Le menu s'ouvre à gauche du bouton sans repousser les autres contrôles. */}
        {menu && (
          <div className="absolute right-full top-0 mr-3">
            <MenuCouches {...p} />
          </div>
        )}
        <button type="button" className={ROND} aria-label="Couches de la carte" aria-expanded={menu} onClick={() => setMenu(!menu)}>
          <IconeCouches />
        </button>
      </div>
      <button type="button" className={`${ROND} pointer-events-auto text-xl`} aria-pressed={p.plein} onClick={() => p.surPlein(!p.plein)}>
        <span aria-hidden="true">{p.plein ? "×" : "⤢"}</span>
        <span className="sr-only">{p.plein ? "Quitter le plein écran" : "Plein écran"}</span>
      </button>
      {p.surLocaliser && (
        <button type="button" className={`${ROND} pointer-events-auto text-blue-700`} aria-label="Me localiser" disabled={p.localisationEnCours} onClick={p.surLocaliser}>
          <IconeLocaliser />
        </button>
      )}
      {/* Sur mobile on zoome avec deux doigts : les boutons laissent la place au panneau. */}
      <div className="pointer-events-auto hidden flex-col overflow-hidden rounded-full border bg-background text-foreground shadow-lg md:flex">
        <button type="button" className="h-14 w-14 text-3xl font-bold" aria-label="Zoomer" onClick={() => p.surZoom(1)}>
          +
        </button>
        <button type="button" className="h-14 w-14 border-t text-3xl font-bold" aria-label="Dézoomer" onClick={() => p.surZoom(-1)}>
          −
        </button>
      </div>
    </div>
  );
}
