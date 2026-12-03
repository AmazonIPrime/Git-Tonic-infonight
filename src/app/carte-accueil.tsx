"use client";

import type { CSSProperties } from "react";
import { Carte, type TraceCarte } from "@/components/carte/carte";
import { usePosition } from "@/components/carte/position";
import { CHANTIERS } from "@/components/navigation";
import { Alerte } from "@/components/ui/alerte";
import { TuileLien } from "@/components/ui/tuile-lien";
import type { Lieu } from "@/lib/data/trajet";

/** La barre flotte au-dessus de la carte : contrôles et panneau latéral (grand écran) commencent sous elle. */
const SOUS_LA_BARRE = {
  "--haut-controles": "calc(var(--hauteur-barre) + 1rem)",
  "--haut-panneau": "calc(var(--hauteur-barre) + 1rem)",
  "--haut-mentions": "calc(var(--hauteur-barre) + 0.75rem)",
} as CSSProperties;

/** Raccourcis vers les chantiers, en cartes de deux colonnes dans la feuille de la carte. */
export function Raccourcis() {
  return (
    <nav aria-label="Raccourcis" className="space-y-2">
      <h2 className="px-1 text-base font-semibold tracking-[-0.01em]">Aller à</h2>
      <ul className="grid grid-cols-2 gap-2">
        {CHANTIERS.map((c) => (
          <li key={c.href}>
            <TuileLien href={c.href} titre={c.titre} resume={c.resume} icone={c.icone} />
          </li>
        ))}
      </ul>
    </nav>
  );
}

/**
 * Accueil : la carte plein écran, centre de l'appli. Position GPS réelle (bouton « Me localiser »), météo en direct
 * de la zone visible, lieux et trajets enregistrés ; la feuille du bas porte la météo et les raccourcis.
 */
export function CarteAccueil({ lieux, traces }: Readonly<{ lieux: readonly Lieu[]; traces: readonly TraceCarte[] }>) {
  const gps = usePosition();
  return (
    <div style={SOUS_LA_BARRE} className="fixed inset-0 z-0">
      <Carte
        classeConteneur="relative h-full w-full"
        position={gps.position}
        centrerSur={gps.position}
        lieux={lieux}
        traces={traces}
        meteo
        surLocaliser={gps.localiser}
        localisationEnCours={gps.enCours}
        titrePanneau="Autour de moi"
        panneau={
          <>
            {gps.erreur && <Alerte niveau="prudence">{gps.erreur}</Alerte>}
            <Raccourcis />
          </>
        }
      />
    </div>
  );
}
