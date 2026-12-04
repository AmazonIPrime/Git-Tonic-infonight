"use client";

import { useEffect, useRef, type MouseEvent, type ReactNode } from "react";
import { cx } from "@/components/ui/classes";
import { lienSms, type ContactUrgence } from "./contacts-urgence";

/** Gros bouton d'un écran d'urgence : blanc sur rouge, 64 px au moins. */
export const BOUTON_URGENCE =
  "flex min-h-16 w-full items-center justify-center rounded-2xl border-2 border-white bg-white px-5 text-center text-2xl font-semibold text-danger-fonce no-underline";
/** Bouton secondaire d'un écran d'urgence : contour blanc sur rouge. */
export const BOUTON_URGENCE_SECONDAIRE =
  "flex min-h-16 w-full items-center justify-center rounded-2xl border-2 border-white/80 bg-transparent px-5 text-center text-xl font-semibold text-white no-underline";

/** Après l'ouverture de l'écran, ou après la fin d'un geste commencé avant : aucun clic ne compte (le doigt qui se lève). */
export const GARDE_CLIC_MS = 700;

/**
 * Garde contre le geste qui a ouvert l'écran : le doigt (ou la touche Espace / Entrée) encore enfoncé sur le bouton SOS
 * se lève au-dessus du dialogue et appuierait sur ce qui s'y trouve (« Fermer », un lien SMS). Un clic est ignoré
 * jusqu'à GARDE_CLIC_MS après l'ouverture, et jusqu'à GARDE_CLIC_MS après la fin d'un geste dont le début n'a pas été vu
 * ici (relâchement d'un pointeur, d'une touche, touche répétée).
 */
function useGardeClics() {
  const jusqua = useRef(0);
  useEffect(() => {
    const maintenant = () => Date.now();
    jusqua.current = maintenant() + GARDE_CLIC_MS;
    const garder = () => {
      jusqua.current = maintenant() + GARDE_CLIC_MS;
    };
    const enfoncees = new Set<string>();
    const surToucheBas = (e: KeyboardEvent) => {
      if (enfoncees.has(e.key)) return;
      if (e.repeat) garder();
      else enfoncees.add(e.key);
    };
    const surToucheHaut = (e: KeyboardEvent) => {
      if (!enfoncees.delete(e.key)) garder();
    };
    globalThis.addEventListener("pointerup", garder, true);
    globalThis.addEventListener("pointercancel", garder, true);
    globalThis.addEventListener("keydown", surToucheBas, true);
    globalThis.addEventListener("keyup", surToucheHaut, true);
    return () => {
      globalThis.removeEventListener("pointerup", garder, true);
      globalThis.removeEventListener("pointercancel", garder, true);
      globalThis.removeEventListener("keydown", surToucheBas, true);
      globalThis.removeEventListener("keyup", surToucheHaut, true);
    };
  }, []);
  return (e: MouseEvent) => {
    if (Date.now() >= jusqua.current) return;
    e.preventDefault();
    e.stopPropagation();
  };
}

/**
 * Écran d'urgence plein écran (relance, chute, SOS) : <dialog> ouvert par showModal(), donc dans la couche supérieure,
 * au-dessus de la barre et de la carte plein écran, focus piégé et fond inerte. Échap ne le ferme pas : seule une
 * réponse de l'explorateur le fait. Monté seulement quand il est visible.
 */
export function FenetreUrgence({
  id,
  titre,
  description,
  children,
}: Readonly<{ id: string; titre: string; description: ReactNode; children: ReactNode }>) {
  const ref = useRef<HTMLDialogElement>(null);
  const gardeClic = useGardeClics();

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => {
      if (d?.open) d.close();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={`${id}-titre`}
      aria-describedby={`${id}-detail`}
      onCancel={(e) => e.preventDefault()}
      onClickCapture={gardeClic}
      className={cx(
        "fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto border-0 bg-danger-aplat p-0 text-white backdrop:bg-black/60",
      )}
    >
      <div className="mx-auto flex min-h-full max-w-lg flex-col justify-center gap-6 px-5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center">
        <h2 id={`${id}-titre`} className="text-4xl font-semibold tracking-tight sm:text-5xl">
          {titre}
        </h2>
        <div id={`${id}-detail`} className="text-xl">
          {description}
        </div>
        {children}
      </div>
    </dialog>
  );
}

/** Liens SMS tout prêts vers les contacts d'urgence (l'appli SMS s'ouvre, il reste à toucher « Envoyer »). */
export function LiensSms({ contacts, message, intro }: Readonly<{ contacts: readonly ContactUrgence[]; message: string; intro: string }>) {
  if (contacts.length === 0) return null;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-lg font-semibold">{intro}</p>
      {contacts.map((contact) => (
        <a key={`${contact.nom}-${contact.telephone}`} href={lienSms(contact, message)} className={BOUTON_URGENCE_SECONDAIRE}>
          SMS à {contact.nom}
        </a>
      ))}
    </div>
  );
}
