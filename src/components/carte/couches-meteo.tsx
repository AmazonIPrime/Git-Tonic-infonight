"use client";

import { divIcon } from "leaflet";
import { useMemo } from "react";
import { Marker, Rectangle } from "react-leaflet";
import { NIVEAU_POINT_CHAUD, niveauChaleur, type PointMeteo } from "@/lib/domain/meteo-carte";
import { COULEURS_CHALEUR, etiquette, type Couche } from "./couches";

type Proprietes = {
  points: readonly PointMeteo[];
  pas: number;
  couche: Couche;
  zones: boolean;
  surChoix: (p: PointMeteo) => void;
};

function icone(p: PointMeteo, couche: Couche) {
  const e = etiquette(p, couche);
  if (!e) return null;
  const fleche = e.rotation === undefined ? "" : `<span style="display:inline-block;transform:rotate(${e.rotation}deg)" aria-hidden="true">↑</span> `;
  const couleurTexte = e.texteClair ? "#FFFFFF" : "#16150F";
  // Étiquette centrée sur la maille quelle que soit sa largeur.
  const style = `position:absolute;transform:translate(-50%,-50%);background:${e.fond};color:${couleurTexte}`;
  return divIcon({
    className: "",
    html: `<span class="etiquette-meteo inline-block whitespace-nowrap rounded-md px-1.5 py-0.5 text-[13px] font-semibold tabular-nums shadow-sm ring-1 ring-black/15" style="${style}">${fleche}${e.texte}</span>`,
    iconSize: [0, 0],
  });
}

/**
 * Mailles météo sur la carte : zones de chaleur (rectangles colorés à partir du niveau « prudence »,
 * bord épais pour les points chauds) et étiquette de la couche choisie. Toucher une maille l'affiche en détail.
 */
export function CouchesMeteo({ points, pas, couche, zones, surChoix }: Readonly<Proprietes>) {
  const icones = useMemo(() => points.map((p) => icone(p, couche)), [points, couche]);
  const demi = pas / 2;
  return (
    <>
      {zones &&
        points.map((p) => {
          const niveau = niveauChaleur(p);
          if (niveau === 0) return null;
          const chaud = niveau >= NIVEAU_POINT_CHAUD;
          return (
            <Rectangle
              key={`zone-${p.lat}-${p.lon}`}
              bounds={[
                [p.lat - demi, p.lon - demi],
                [p.lat + demi, p.lon + demi],
              ]}
              pathOptions={{ color: COULEURS_CHALEUR[niveau], weight: chaud ? 3 : 0, fillOpacity: chaud ? 0.45 : 0.3, bubblingMouseEvents: false }}
              eventHandlers={{ click: () => surChoix(p) }}
            />
          );
        })}
      {points.map((p, i) => {
        const ic = icones[i];
        return ic ? <Marker key={`etiquette-${p.lat}-${p.lon}`} position={[p.lat, p.lon]} icon={ic} eventHandlers={{ click: () => surChoix(p) }} /> : null;
      })}
    </>
  );
}
