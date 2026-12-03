"use client";

import "leaflet/dist/leaflet.css";
import type { Map as CarteL } from "leaflet";
import { useCallback, useEffect, useState } from "react";
import { CircleMarker, MapContainer, Polyline, TileLayer, Tooltip, useMap, useMapEvents } from "react-leaflet";
import type { Bornes, PointMeteo } from "@/lib/domain/meteo-carte";
import type { PointGps } from "@/lib/domain/trajet";
import { ControlesCarte } from "./controles";
import { FONDS, type Couche, type Fond } from "./couches";
import { CouchesMeteo } from "./couches-meteo";
import { useMeteoVue } from "./meteo-vue";
import { Panneau } from "./panneau";
import { PanneauMeteo, resumeMeteo } from "./panneau-meteo";
import type { ProprietesCarte } from "./types";

/** Vue de départ (désert du Namib) tant qu'on n'a ni position GPS ni point : simple cadrage, aucune donnée. */
const VUE_INITIALE: [number, number] = [-24.75, 15.3];
const CONTENEUR_PAR_DEFAUT = "relative h-[60vh] w-full overflow-hidden rounded-2xl border border-ligne bg-creux shadow-sm";
/** Sur mobile, le panneau couvre le bas de la carte : les mentions des sources passent en haut à gauche. */
const MENTIONS_EN_HAUT =
  "max-md:[&_.leaflet-bottom.leaflet-right]:top-0 max-md:[&_.leaflet-bottom.leaflet-right]:bottom-auto max-md:[&_.leaflet-bottom.leaflet-right]:right-auto max-md:[&_.leaflet-bottom.leaflet-right]:left-0";

const COULEUR_LIEU = { camp: "#2E4A20", helisurface: "#16150F", repere: "#625D53" } as const;
/** Hex et non var() : les attributs SVG de Leaflet ne lisent pas les variables CSS de façon fiable. */
const ANNEAU = "#FFFDF8";
const ENCRE = "#16150F";
/** Bleu de position : la convention des applications de cartes. */
const POSITION = "#1F6FB2";

/** Respecte prefers-reduced-motion (jsdom n'a pas matchMedia). */
const mouvementReduit = () => typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function Clics({ surClic }: Readonly<{ surClic?: (p: PointGps) => void }>) {
  useMapEvents({ click: (e) => surClic?.({ lat: e.latlng.lat, lon: e.latlng.lng }) });
  return null;
}

function Recentrer({ cible }: Readonly<{ cible: PointGps | null }>) {
  const carte = useMap();
  useEffect(() => {
    if (cible) carte.flyTo([cible.lat, cible.lon], Math.max(carte.getZoom(), 13), { animate: !mouvementReduit() });
  }, [carte, cible]);
  return null;
}

function bornesDe(carte: CarteL): Bornes {
  const b = carte.getBounds();
  return { nord: Math.min(90, b.getNorth()), sud: Math.max(-90, b.getSouth()), est: Math.min(180, b.getEast()), ouest: Math.max(-180, b.getWest()) };
}

/** Signale la zone visible au chargement puis à chaque déplacement terminé. */
function SuiviVue({ surVue }: Readonly<{ surVue: (b: Bornes) => void }>) {
  const carte = useMap();
  useEffect(() => surVue(bornesDe(carte)), [carte, surVue]);
  useMapEvents({ moveend: () => surVue(bornesDe(carte)) });
  return null;
}

export default function CarteLeaflet({
  position,
  points = [],
  lieux = [],
  traces = [],
  surClic,
  centrerSur,
  meteo = false,
  surLocaliser,
  localisationEnCours,
  classeConteneur = CONTENEUR_PAR_DEFAUT,
  titrePanneau = "Météo de la zone",
  panneau,
}: Readonly<ProprietesCarte>) {
  const [carte, setCarte] = useState<CarteL | null>(null);
  const [fond, setFond] = useState<Fond>("plan");
  const [couche, setCouche] = useState<Couche>("temperature");
  const [zones, setZones] = useState(true);
  const [plein, setPlein] = useState(false);
  const [bornes, setBornes] = useState<Bornes | null>(null);
  const [choisi, setChoisi] = useState<PointMeteo | null>(null);
  const donnees = useMeteoVue(bornes, meteo);
  const surVue = useCallback((b: Bornes) => setBornes(b), []);
  const tuiles = FONDS[fond];

  // La carte change de taille en plein écran : Leaflet doit recalculer ses tuiles.
  useEffect(() => {
    carte?.invalidateSize();
  }, [carte, plein]);

  const avecPanneau = meteo || panneau !== undefined;
  const trace = points.map((p) => [p.lat, p.lon] as [number, number]);

  return (
    <div data-fond={fond} className={`${plein ? "fixed inset-0 z-[1100] bg-fond" : classeConteneur} ${MENTIONS_EN_HAUT}`}>
      <MapContainer ref={setCarte} center={VUE_INITIALE} zoom={7} zoomControl={false} className="h-full w-full" scrollWheelZoom>
        <TileLayer key={fond} attribution={tuiles.attribution} url={tuiles.url} maxNativeZoom={tuiles.maxNativeZoom} maxZoom={19} />
        <Clics surClic={surClic} />
        <Recentrer cible={centrerSur ?? null} />
        {meteo && <SuiviVue surVue={surVue} />}
        {meteo && donnees.grille && (
          <CouchesMeteo points={donnees.grille.points} pas={donnees.grille.pas} couche={couche} zones={zones} surChoix={setChoisi} />
        )}
        {traces.map((t) => (
          <Polyline
            key={t.id}
            positions={t.points.map((p) => [p.lat, p.lon])}
            pathOptions={{ color: t.couleur ?? "#625D53", weight: 3, opacity: 0.85, dashArray: "6 6", lineCap: "round" }}
          />
        ))}
        {/* Trajet en cours en encre (le rouge veut dire danger), sur une doublure claire lisible sur satellite. */}
        {points.length > 1 && (
          <>
            <Polyline interactive={false} positions={trace} pathOptions={{ color: ANNEAU, weight: 7, opacity: 0.9, lineCap: "round", lineJoin: "round" }} />
            <Polyline positions={trace} pathOptions={{ color: ENCRE, weight: 3.5, lineCap: "round", lineJoin: "round" }} />
          </>
        )}
        {points.map((p, i) => (
          <CircleMarker key={`${i}-${p.lat}-${p.lon}`} center={[p.lat, p.lon]} radius={6} pathOptions={{ color: ANNEAU, weight: 2, fillColor: ENCRE, fillOpacity: 1 }}>
            <Tooltip>Point {i + 1}</Tooltip>
          </CircleMarker>
        ))}
        {lieux.map((l) => (
          <CircleMarker key={l.id} center={[l.lat, l.lon]} radius={8} pathOptions={{ color: ANNEAU, weight: 2, fillColor: COULEUR_LIEU[l.type], fillOpacity: 1 }}>
            <Tooltip permanent>{l.nom}</Tooltip>
          </CircleMarker>
        ))}
        {/* Position fixe, sans pulsation : halo non interactif et point bleu cerclé de blanc. */}
        {position && (
          <>
            <CircleMarker interactive={false} center={[position.lat, position.lon]} radius={18} pathOptions={{ stroke: false, fillColor: POSITION, fillOpacity: 0.16 }} />
            <CircleMarker center={[position.lat, position.lon]} radius={7} pathOptions={{ color: "#FFFFFF", weight: 3, fillColor: POSITION, fillOpacity: 1 }}>
              <Tooltip>Ma position</Tooltip>
            </CircleMarker>
          </>
        )}
      </MapContainer>
      <ControlesCarte
        fond={fond}
        surFond={setFond}
        meteo={meteo}
        couche={couche}
        surCouche={setCouche}
        zones={zones}
        surZones={setZones}
        surZoom={(sens) => (sens > 0 ? carte?.zoomIn() : carte?.zoomOut())}
        surLocaliser={surLocaliser}
        localisationEnCours={localisationEnCours}
        plein={plein}
        surPlein={setPlein}
      />
      {avecPanneau && (
        <Panneau titre={titrePanneau} resume={meteo ? resumeMeteo(donnees) : null}>
          {meteo && <PanneauMeteo meteo={donnees} choisi={choisi} />}
          {panneau}
        </Panneau>
      )}
    </div>
  );
}
