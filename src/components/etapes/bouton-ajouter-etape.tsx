"use client";

import { useId, useRef, useState, type Ref } from "react";
import { classesBouton } from "@/components/ui/bouton";
import { cx } from "@/components/ui/classes";
import { Icone, type NomIcone } from "@/components/ui/icones";
import { MAX_ETAPES, MESSAGES_REFUS } from "@/lib/domain/etapes";

export type ProprietesAjouterEtape = {
  /** Nombre d'étapes déjà posées : au maximum, le bouton est inactif et dit pourquoi. */
  nombre: number;
  /** Chaque choix n'apparaît que si son rappel est fourni (pas de lieu enregistré : pas de « Lieu enregistré »). */
  surRechercher?: () => void;
  surChoisirSurCarte?: () => void;
  surLieuEnregistre?: () => void;
  /** Référence du bouton, pour y rendre le focus (par ex. après le retrait de la dernière étape). */
  ref?: Ref<HTMLButtonElement>;
  className?: string;
};

type Choix = { cle: string; nom: string; detail: string; icone: NomIcone; rappel: (() => void) | undefined };

/** Choix proposé : rangée de 48 px, icône, nom puis précision (même dessin que les suggestions de la recherche). */
function Option({ choix, surChoix }: Readonly<{ choix: Choix; surChoix: () => void }>) {
  return (
    <li>
      <button type="button" onClick={surChoix} className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-creux">
        <Icone nom={choix.icone} className="text-encre-3" />
        <span className="min-w-0">
          <span className="block truncate font-medium text-encre">{choix.nom}</span>
          <span className="block truncate text-sm text-encre-3">{choix.detail}</span>
        </span>
      </button>
    </li>
  );
}

/**
 * « Ajouter une étape » : ouvre sous le bouton trois façons de choisir le point (adresse, carte, lieu enregistré).
 * L'écran /carte fournit la recherche et le choix sur la carte par les rappels. Échap referme.
 */
export function BoutonAjouterEtape({ nombre, surRechercher, surChoisirSurCarte, surLieuEnregistre, ref, className }: Readonly<ProprietesAjouterEtape>) {
  const id = useId();
  const idMaximum = useId();
  const [ouvert, setOuvert] = useState(false);
  const bouton = useRef<HTMLButtonElement | null>(null);
  const plein = nombre >= MAX_ETAPES;
  const choix: Choix[] = [
    { cle: "adresse", nom: "Rechercher une adresse", detail: "Ville, lieu, adresse", icone: "recherche", rappel: surRechercher },
    { cle: "carte", nom: "Choisir sur la carte", detail: "Touche l'endroit voulu", icone: "trace", rappel: surChoisirSurCarte },
    { cle: "lieu", nom: "Lieu enregistré", detail: "Camp, hélisurface, repère", icone: "repere", rappel: surLieuEnregistre },
  ];
  const disponibles = choix.filter((c) => c.rappel !== undefined);
  // Maximum atteint ou plus aucun choix pendant que la liste est ouverte : on la replie pour de bon (sinon elle
  // réapparaîtrait seule au retrait d'une étape, et aria-expanded mentirait).
  if (ouvert && (plein || disponibles.length === 0)) setOuvert(false);
  const deplie = ouvert && !plein && disponibles.length > 0;

  function referencer(element: HTMLButtonElement | null) {
    bouton.current = element;
    if (typeof ref === "function") ref(element);
    else if (ref) ref.current = element;
  }

  return (
    <div
      className={cx("space-y-1", className)}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !ouvert) return;
        e.stopPropagation();
        setOuvert(false);
        bouton.current?.focus();
      }}
    >
      <button
        ref={referencer}
        type="button"
        aria-expanded={deplie}
        aria-controls={deplie ? id : undefined}
        // Au maximum, le bouton reste atteignable pour que la raison (aria-describedby) soit lue.
        aria-disabled={plein || undefined}
        aria-describedby={plein ? idMaximum : undefined}
        disabled={!plein && disponibles.length === 0}
        onClick={() => {
          if (!plein) setOuvert((o) => !o);
        }}
        className={cx(
          classesBouton({ variante: "secondaire", pleineLargeur: true }),
          "aria-disabled:cursor-not-allowed aria-disabled:opacity-45 aria-disabled:hover:bg-surface",
        )}
      >
        <Icone nom="plus" />
        Ajouter une étape
      </button>
      {plein && (
        <p id={idMaximum} className="px-1 text-sm text-encre-2">
          {MESSAGES_REFUS.maximum}
        </p>
      )}
      {deplie && (
        <ul id={id} aria-label="Ajouter une étape" className="rounded-2xl border border-ligne bg-surface p-1 shadow-sm">
          {disponibles.map((c) => (
            <Option
              key={c.cle}
              choix={c}
              surChoix={() => {
                // L'option disparaît : le focus revient au bouton (le rappel peut ensuite le déplacer).
                bouton.current?.focus();
                setOuvert(false);
                c.rappel?.();
              }}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
