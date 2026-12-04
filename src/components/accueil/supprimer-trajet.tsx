"use client";

import { useId, useRef } from "react";
import { supprimerUnTrajet } from "@/app/trajet/actions";
import { Bouton } from "@/components/ui/bouton";
import { Icone } from "@/components/ui/icones";

/** Espace insécable avant la flèche : à la coupure, « → » reste avec le départ au lieu d'ouvrir la ligne suivante. */
const LIER_FLECHE = /\s→\s/gu;

/**
 * Corbeille d'une carte de trajet et sa confirmation. Dialog natif modal : le reste de la page est inerte (focus piégé),
 * Échap annule, le focus revient à la corbeille. « Supprimer » appelle la Server Action supprimerUnTrajet, qui rafraîchit
 * l'accueil : la carte disparaît. Le focus s'ouvre sur « Annuler » (l'action est définitive).
 */
export function SupprimerTrajet({ id, nom }: Readonly<{ id: number; nom: string }>) {
  const boite = useRef<HTMLDialogElement>(null);
  const titre = useId();
  const fermer = () => boite.current?.close();

  return (
    <>
      <Bouton
        variante="secondaire"
        taille="icone"
        aria-label={`Supprimer le trajet ${nom}`}
        aria-haspopup="dialog"
        onClick={() => {
          boite.current?.showModal();
          boite.current?.querySelector<HTMLButtonElement>("[data-annuler]")?.focus();
        }}
      >
        <Icone nom="corbeille" />
      </Bouton>
      <dialog
        ref={boite}
        aria-labelledby={titre}
        onClick={(e) => {
          // Clic sur le fond (hors de la boîte) : on annule.
          if (e.target === e.currentTarget) fermer();
        }}
        className="m-auto w-[min(22rem,calc(100vw-2rem))] rounded-[1.125rem] border border-ligne bg-surface p-0 text-encre shadow-xl backdrop:bg-voile"
      >
        <form
          action={async (donnees) => {
            await supprimerUnTrajet(donnees);
            fermer();
          }}
          className="p-5"
        >
          <h2 id={titre} className="text-lg leading-snug font-semibold [overflow-wrap:break-word]">
            Supprimer « {nom.replaceAll(LIER_FLECHE, " → ")} » ?
          </h2>
          <p className="mt-1 text-encre-2">Cette action est définitive.</p>
          <input type="hidden" name="id" value={id} />
          <div className="mt-5 flex justify-end gap-2">
            <Bouton data-annuler="" variante="secondaire" onClick={fermer}>
              Annuler
            </Bouton>
            <Bouton type="submit" variante="danger">
              Supprimer
            </Bouton>
          </div>
        </form>
      </dialog>
    </>
  );
}
