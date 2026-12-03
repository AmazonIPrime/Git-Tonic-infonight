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
const CONTENEUR_PAR_DEFAUT = "relative h-[60vh] w-full overflow-hidden rounded border";
/** Sur mobile, le panneau couvre le bas de la carte : les mentions des sources passent en haut à gauche. */
const MENTIONS_EN_HAUT =
  "max-md:[&_.leaflet-bottom.leaflet-right]:top-0 max-md:[&_.leaflet-bottom.leaflet-right]:bottom-auto max-md:[&_.leaflet-bottom.leaflet-right]:right-auto max-md:[&_.leaflet-bottom.leaflet-right]:left-0";

const COULEUR_LIEU = { camp: "#15803d", helisurface: "#1d4ed8", repere: "#7c3aed" } as const;

function Clics({ surClic }: Readonly<{ surClic?: (p: PointGps) => void }>) {
  useMapEvents({ click: (e) => surClic?.({ lat: e.latlng.lat, lon: e.latlng.lng }) });
  return null;
}

function Recentrer({ cible }: Readonly<{ cible: PointGps | null }>) {
  const carte = useMap();
  useEffect(() => {
    if (cible) carte.flyTo([cible.lat, cible.lon], Math.max(carte.getZoom(), 13));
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

  return (
    <div className={`${plein ? "fixed inset-0 z-[1100] bg-background" : classeConteneur} ${MENTIONS_EN_HAUT}`}>
      <MapContainer ref={setCarte} center={VUE_INITIALE} zoom={7} zoomControl={false} className="h-full w-full" scrollWheelZoom>
        <TileLayer key={fond} attribution={tuiles.attribution} url={tuiles.url} maxNativeZoom={tuiles.maxNativeZoom} maxZoom={19} />
        <Clics surClic={surClic} />
        <Recentrer cible={centrerSur ?? null} />
        {meteo && <SuiviVue surVue={surVue} />}
        {meteo && donnees.grille && (
          <CouchesMeteo points={donnees.grille.points} pas={donnees.grille.pas} couche={couche} zones={zones} surChoix={setChoisi} />
        )}
        {traces.map((t) => (
          <Polyline key={t.id} positions={t.points.map((p) => [p.lat, p.lon])} pathOptions={{ color: t.couleur ?? "#64748b", weight: 3 }} />
        ))}
        {points.length > 1 && <Polyline positions={points.map((p) => [p.lat, p.lon])} pathOptions={{ color: "#dc2626", weight: 4 }} />}
        {points.map((p, i) => (
          <CircleMarker key={`${i}-${p.lat}-${p.lon}`} center={[p.lat, p.lon]} radius={7} pathOptions={{ color: "#dc2626" }}>
            <Tooltip>Point {i + 1}</Tooltip>
          </CircleMarker>
        ))}
        {lieux.map((l) => (
          <CircleMarker key={l.id} center={[l.lat, l.lon]} radius={9} pathOptions={{ color: COULEUR_LIEU[l.type] }}>
            <Tooltip permanent>{l.nom}</Tooltip>
          </CircleMarker>
        ))}
        {position && (
          <CircleMarker center={[position.lat, position.lon]} radius={8} pathOptions={{ color: "#0ea5e9", fillOpacity: 0.9 }}>
            <Tooltip>Ma position</Tooltip>
          </CircleMarker>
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
