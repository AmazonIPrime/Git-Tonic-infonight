"use client";

import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type KeyboardEvent, type Ref } from "react";
import { classesBouton } from "@/components/ui/bouton";
import { cx } from "@/components/ui/classes";
import { Icone } from "@/components/ui/icones";
import { deplacerEtape, retirerEtape, type Etape } from "@/lib/domain/etapes";
import { PastilleEtape } from "./pastille";

type Action = "monter" | "descendre" | "retirer";
/** Cible du focus, valable seulement si la liste reçue est celle qu'on a proposée (ids dans l'ordre). */
type Focus = { id: string; action: Action; attendu: string };

export type ProprietesListeEtapes = {
  etapes: readonly Etape[];
  /** Nouvelle liste après un déplacement ou un retrait (composant contrôlé). */
  surChange: (etapes: Etape[]) => void;
  /** Appelé quand la dernière étape est retirée : le parent remet le focus (par ex. sur « Ajouter une étape »). */
  surVide?: () => void;
  className?: string;
};

const cleBouton = (id: string, action: Action) => `${id}|${action}`;
const cleListe = (etapes: readonly Etape[]) => etapes.map((e) => e.id).join(";");

/** Le bouton pressé garde le focus, sauf s'il devient inactif en tête ou en fin de liste : son voisin le prend. */
function actionApres(depuis: Action, vers: number, longueur: number): Action {
  if (depuis === "monter" && vers === 0) return "descendre";
  if (depuis === "descendre" && vers === longueur - 1) return "monter";
  return depuis;
}

/** Espace insécable alternée : un message identique au précédent change quand même le texte, il est relu. */
const RELANCE = "\u00A0";

/** Bouton-icône de 44 px du kit (neutre, discret), qui transmet sa référence pour que le focus suive l'étape. */
function BoutonRangee({ ref, className, ...rest }: Readonly<ButtonHTMLAttributes<HTMLButtonElement> & { ref: Ref<HTMLButtonElement> }>) {
  return <button ref={ref} type="button" className={cx(classesBouton({ variante: "discret", taille: "icone" }), className)} {...rest} />;
}

/**
 * Étapes entre le Départ et l'Arrivée : une rangée de 48 px par étape (pastille numérotée, nom, monter, descendre,
 * retirer). Réordonnable aux boutons et au clavier (Alt + flèche haut ou bas) ; le focus suit l'étape déplacée,
 * une zone « status » annonce la nouvelle place.
 */
export function ListeEtapes({ etapes, surChange, surVide, className }: Readonly<ProprietesListeEtapes>) {
  const aide = useId();
  const [annonce, setAnnonce] = useState({ texte: "", numero: 0 });
  // Cible du focus après un déplacement ou un retrait, consommée une seule fois et seulement si la liste reçue est
  // celle qu'on a proposée : une liste changée ailleurs (étape ajoutée depuis la recherche ou la carte, changement
  // refusé par le parent) ne vole jamais le focus.
  const focus = useRef<Focus | null>(null);
  const boutons = useRef(new Map<string, HTMLButtonElement>());

  useEffect(() => {
    const cible = focus.current;
    focus.current = null;
    if (cible?.attendu === cleListe(etapes)) boutons.current.get(cleBouton(cible.id, cible.action))?.focus();
  }, [etapes]);

  const annoncer = (texte: string) => setAnnonce((a) => ({ texte, numero: a.numero + 1 }));

  function proposer(nouvelle: Etape[], cible: Omit<Focus, "attendu"> | null) {
    focus.current = cible && { ...cible, attendu: cleListe(nouvelle) };
    surChange(nouvelle);
  }

  const enregistrer = (id: string, action: Action) => (element: HTMLButtonElement | null) => {
    const cle = cleBouton(id, action);
    if (element) boutons.current.set(cle, element);
    else boutons.current.delete(cle);
  };

  function deplacer(index: number, sens: -1 | 1, depuis: Action) {
    const vers = index + sens;
    if (vers < 0 || vers >= etapes.length) return;
    const etape = etapes[index];
    annoncer(`${etape.nom} : étape ${vers + 1} sur ${etapes.length}.`);
    proposer(deplacerEtape(etapes, index, vers), { id: etape.id, action: actionApres(depuis, vers, etapes.length) });
  }

  function retirer(index: number) {
    const etape = etapes[index];
    const voisine = etapes[index + 1] ?? etapes[index - 1];
    annoncer(`Étape ${etape.nom} retirée.`);
    proposer(retirerEtape(etapes, etape.id), voisine ? { id: voisine.id, action: "retirer" } : null);
    if (!voisine) surVide?.();
  }

  function clavier(index: number, depuis: Action, e: KeyboardEvent<HTMLButtonElement>) {
    if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
    e.preventDefault();
    deplacer(index, e.key === "ArrowUp" ? -1 : 1, depuis);
  }

  return (
    <div className={className}>
      <p role="status" className="sr-only">
        {annonce.texte}
        {annonce.numero % 2 === 0 ? RELANCE : ""}
      </p>
      {etapes.length > 0 && (
        <>
          <p id={aide} className="sr-only">
            Alt et flèche haut ou bas pour déplacer une étape.
          </p>
          <ol aria-label="Étapes" aria-describedby={aide} className="space-y-1.5">
            {etapes.map((etape, i) => {
              const libelle = `l'étape ${i + 1} : ${etape.nom}`;
              return (
                <li key={etape.id} className="flex min-h-12 items-center gap-1 rounded-xl border border-ligne bg-surface py-0.5 pr-0.5 pl-2.5">
                  <PastilleEtape numero={i + 1} decorative />
                  <span className="min-w-0 flex-1 truncate px-1.5 text-base font-medium text-encre">{etape.nom}</span>
                  <BoutonRangee
                    ref={enregistrer(etape.id, "monter")}
                    aria-label={`Monter ${libelle}`}
                    aria-keyshortcuts="Alt+ArrowUp"
                    disabled={i === 0}
                    onClick={() => deplacer(i, -1, "monter")}
                    onKeyDown={(e) => clavier(i, "monter", e)}
                  >
                    <Icone nom="chevron-bas" className="rotate-180" />
                  </BoutonRangee>
                  <BoutonRangee
                    ref={enregistrer(etape.id, "descendre")}
                    aria-label={`Descendre ${libelle}`}
                    aria-keyshortcuts="Alt+ArrowDown"
                    disabled={i === etapes.length - 1}
                    onClick={() => deplacer(i, 1, "descendre")}
                    onKeyDown={(e) => clavier(i, "descendre", e)}
                  >
                    <Icone nom="chevron-bas" />
                  </BoutonRangee>
                  <BoutonRangee
                    ref={enregistrer(etape.id, "retirer")}
                    aria-label={`Retirer ${libelle}`}
                    className="text-encre-2"
                    onClick={() => retirer(i)}
                    onKeyDown={(e) => clavier(i, "retirer", e)}
                  >
                    <Icone nom="fermer" />
                  </BoutonRangee>
                </li>
              );
            })}
          </ol>
        </>
      )}
    </div>
  );
}
