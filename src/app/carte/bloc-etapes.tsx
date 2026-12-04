"use client";

import { useRef, useState } from "react";
import { BoutonAjouterEtape } from "@/components/etapes/bouton-ajouter-etape";
import { ListeEtapes } from "@/components/etapes/liste-etapes";
import { Alerte } from "@/components/ui/alerte";
import type { Lieu } from "@/lib/data/trajet";
import type { PointGps } from "@/lib/domain/trajet";
import type { Etape, EtapePassage } from "./etapes";
import { ChampEtape, choixLieux, PanneauHaut } from "./recherche";

export type ProprietesBlocEtapes = {
  etapes: readonly EtapePassage[];
  /** Liste réordonnée ou raccourcie (composant contrôlé). */
  surEtapes: (etapes: EtapePassage[]) => void;
  /** Point choisi (adresse, lieu enregistré) : le parent l'ajoute au plus petit détour, ou dit pourquoi il refuse. */
  surAjouter: (choix: Etape) => void;
  /** Refus du dernier ajout (maximum, doublon, trop près d'une extrémité…), null sinon. */
  erreur: string | null;
  lieux: readonly Lieu[];
  position: PointGps | null;
  /** « Choisir sur la carte » : le parent ferme le panneau et attend un toucher. */
  surChoisirSurCarte: () => void;
};

/**
 * Étapes de passage entre le départ et l'arrivée : liste numérotée (monter, descendre, retirer), puis « Ajouter une
 * étape » (adresse, carte, lieu enregistré). La recherche d'adresse réutilise le champ du départ et de l'arrivée.
 */
export function BlocEtapes(p: Readonly<ProprietesBlocEtapes>) {
  const [champ, setChamp] = useState(false);
  const ajouter = useRef<HTMLButtonElement>(null);
  const ouvrirChamp = () => setChamp(true);
  return (
    <div className="space-y-2">
      {p.etapes.length > 0 && <ListeEtapes etapes={p.etapes} surChange={p.surEtapes} surVide={() => ajouter.current?.focus()} />}
      {champ && (
        <ChampEtape
          libelle="Étape"
          etape={null}
          surEtape={(e) => {
            setChamp(false);
            p.surAjouter(e);
          }}
          rapides={choixLieux(p.lieux)}
          pres={p.position}
          surChoisirSurCarte={() => {
            setChamp(false);
            p.surChoisirSurCarte();
          }}
          focusAuMontage
        />
      )}
      <BoutonAjouterEtape
        ref={ajouter}
        nombre={p.etapes.length}
        surRechercher={ouvrirChamp}
        surChoisirSurCarte={p.surChoisirSurCarte}
        surLieuEnregistre={p.lieux.length > 0 ? ouvrirChamp : undefined}
      />
      {p.erreur && <Alerte niveau="prudence">{p.erreur}</Alerte>}
    </div>
  );
}

/**
 * Ajout d'une étape pendant la navigation : panneau du haut avec le champ « Étape » (adresse, lieux enregistrés,
 * choix sur la carte). L'itinéraire est ensuite recalculé depuis la position, par les étapes qui restent.
 */
export function PanneauEtapeEnRoute({
  lieux,
  position,
  surAjouter,
  surChoisirSurCarte,
  surFermer,
}: Readonly<{ lieux: readonly Lieu[]; position: PointGps | null; surAjouter: (choix: Etape) => void; surChoisirSurCarte: () => void; surFermer: () => void }>) {
  return (
    <PanneauHaut titre="Ajouter une étape" libelleFermer="Revenir à la navigation" surFermer={surFermer}>
      <ChampEtape libelle="Étape" etape={null} surEtape={surAjouter} rapides={choixLieux(lieux)} pres={position} surChoisirSurCarte={surChoisirSurCarte} focusAuMontage />
      <p className="px-1 text-sm text-encre-3">L&apos;itinéraire sera recalculé depuis ta position, par les étapes qui restent.</p>
    </PanneauHaut>
  );
}
