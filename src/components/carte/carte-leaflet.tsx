"use client";

import "leaflet/dist/leaflet.css";
import { useEffect } from "react";
import { CircleMarker, MapContainer, Polyline, TileLayer, Tooltip, useMap, useMapEvents } from "react-leaflet";
import type { PointGps } from "@/lib/domain/trajet";
import type { ProprietesCarte } from "./types";

/** Vue de départ (désert du Namib) tant qu'on n'a ni position GPS ni point : simple cadrage, aucune donnée. */
const VUE_INITIALE: [number, number] = [-24.75, 15.3];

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

export default function CarteLeaflet({ position, points = [], lieux = [], traces = [], surClic, centrerSur }: Readonly<ProprietesCarte>) {
  return (
    <MapContainer center={VUE_INITIALE} zoom={7} className="h-[60vh] w-full rounded border" scrollWheelZoom>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">contributeurs OpenStreetMap</a>'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        maxZoom={19}
      />
      <Clics surClic={surClic} />
      <Recentrer cible={centrerSur ?? null} />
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
  );
}
