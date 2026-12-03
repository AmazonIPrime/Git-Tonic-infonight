/** Données factices partagées par les tests de la météo sur la carte (jamais utilisées par l'appli). */
import type { Mesure, PointMeteo } from "@/lib/domain/meteo-carte";

export const MESURE: Mesure = {
  temperature: 30,
  ressenti: 29,
  humidite: 20,
  vent: 15,
  rafales: 25,
  direction: 180,
  uv: 9,
  precipitation: 0,
  releveA: "2026-12-03T12:00:00Z",
};

export function pointMeteo(lat: number, lon: number, valeurs: Partial<Mesure> = {}): PointMeteo {
  return { lat, lon, ...MESURE, ...valeurs, recuLe: "2026-12-03T12:05:00.000Z" };
}

/** Un lieu tel que renvoyé par Open-Meteo pour `current=...`. */
export function lieuOpenMeteo(valeurs: Partial<Mesure> = {}) {
  const m = { ...MESURE, ...valeurs };
  return {
    latitude: -24.7,
    longitude: 15.3,
    current: {
      time: m.releveA.slice(0, 16),
      interval: 900,
      temperature_2m: m.temperature,
      apparent_temperature: m.ressenti,
      relative_humidity_2m: m.humidite,
      wind_speed_10m: m.vent,
      wind_gusts_10m: m.rafales,
      wind_direction_10m: m.direction,
      uv_index: m.uv,
      precipitation: m.precipitation,
    },
  };
}
