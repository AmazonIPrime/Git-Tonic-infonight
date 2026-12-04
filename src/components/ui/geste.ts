"use client";

import { useEffect, useRef, type PointerEvent as EvenementPointeur } from "react";

/** Distance (px) avant qu'un mouvement soit pris pour un geste : en deçà, c'est un toucher ou un défilement. */
const AMORCE = 8;
/** Vitesse (px/ms) à partir de laquelle un geste court compte quand même comme un coup de pouce. */
const VITESSE_COUP_DE_POUCE = 0.5;
/** Distance minimale (px) d'un coup de pouce : pas de réaction à un simple frémissement. */
const DISTANCE_COUP_DE_POUCE = 16;

/**
 * Un geste mené jusqu'au bout : assez long, ou court mais vif. `distance` et `vitesse` sont comptées dans le sens
 * voulu (positives quand le doigt va vers la fermeture ou l'ouverture).
 */
export function gesteAbouti(distance: number, vitesse: number, seuil: number): boolean {
  return distance >= seuil || (distance >= DISTANCE_COUP_DE_POUCE && vitesse >= VITESSE_COUP_DE_POUCE);
}

export type OptionsGeste = {
  /** Premier mouvement qui dépasse l'amorce : le geste est-il pour nous ? Sinon il est laissé au navigateur. */
  reconnait: (dx: number, dy: number) => boolean;
  /** Le doigt suit : écart depuis le point de départ. */
  suivi: (dx: number, dy: number) => void;
  /** Doigt levé : écart final et vitesse en px/ms. */
  fin: (dx: number, dy: number, vx: number, vy: number) => void;
  /** Geste interrompu par le système (pointercancel) : tout revient à sa place. */
  annule: () => void;
};

type Course = { id: number; x: number; y: number; reconnu: boolean; dx: number; dy: number; vx: number; vy: number; t: number };

/**
 * Glissement au doigt ou à la souris, par Pointer Events, sans bibliothèque. À poser sur l'élément qui reçoit le
 * geste (avec `touch-action` adapté en CSS). Un geste reconnu capture le pointeur et supprime le clic qui suit :
 * `unGesteVientDeFinir()` le dit une fois (à lire dans le onClick du bouton concerné).
 */
export function useGeste(options: OptionsGeste) {
  const courant = useRef(options);
  const course = useRef<Course | null>(null);
  const termine = useRef(false);
  useEffect(() => {
    courant.current = options;
  });

  function auDepart(e: EvenementPointeur<HTMLElement>) {
    if (e.button !== 0 || course.current) return;
    termine.current = false;
    course.current = { id: e.pointerId, x: e.clientX, y: e.clientY, reconnu: false, dx: 0, dy: 0, vx: 0, vy: 0, t: performance.now() };
  }

  function enMouvement(e: EvenementPointeur<HTMLElement>) {
    const c = course.current;
    if (c?.id !== e.pointerId) return;
    const dx = e.clientX - c.x;
    const dy = e.clientY - c.y;
    if (!c.reconnu) {
      if (Math.hypot(dx, dy) < AMORCE) return;
      if (!courant.current.reconnait(dx, dy)) {
        course.current = null;
        return;
      }
      c.reconnu = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    const maintenant = performance.now();
    const dt = Math.max(maintenant - c.t, 1);
    // Vitesse de la dernière portion, avec un peu d'inertie pour ne pas dépendre d'un seul échantillon.
    c.vx = 0.5 * c.vx + (0.5 * (dx - c.dx)) / dt;
    c.vy = 0.5 * c.vy + (0.5 * (dy - c.dy)) / dt;
    c.dx = dx;
    c.dy = dy;
    c.t = maintenant;
    courant.current.suivi(dx, dy);
  }

  function auRelache(e: EvenementPointeur<HTMLElement>) {
    const c = course.current;
    if (c?.id !== e.pointerId) return;
    course.current = null;
    if (!c.reconnu) return;
    termine.current = true;
    courant.current.fin(e.clientX - c.x, e.clientY - c.y, c.vx, c.vy);
  }

  function enAnnulation(e: EvenementPointeur<HTMLElement>) {
    const c = course.current;
    if (c?.id !== e.pointerId) return;
    course.current = null;
    if (c.reconnu) courant.current.annule();
  }

  /** Vrai une seule fois après un geste reconnu : le clic fantôme qui suit le relâchement doit être ignoré. */
  function unGesteVientDeFinir(): boolean {
    const r = termine.current;
    termine.current = false;
    return r;
  }

  return {
    poignees: { onPointerDown: auDepart, onPointerMove: enMouvement, onPointerUp: auRelache, onPointerCancel: enAnnulation },
    unGesteVientDeFinir,
  };
}
