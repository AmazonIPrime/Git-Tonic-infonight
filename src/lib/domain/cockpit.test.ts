import { describe, expect, it } from "vitest";
import { alertes, distanceKm, lirePosition, lireReleve } from "./cockpit";

const reponse = {
  current: { time: "2026-12-03T21:15", temperature_2m: 26.7, relative_humidity_2m: 26, wind_speed_10m: 19, weather_code: 0 },
  hourly: { time: ["2026-12-03T22:00", "2026-12-03T23:00"], temperature_2m: [25, 41], wind_speed_10m: [60, 10], weather_code: [95, 0] },
};

describe("cockpit", () => {
  it("lit une position valide et refuse le reste", () => {
    expect(lirePosition("-24.7", "15.4")).toEqual({ lat: -24.7, lon: 15.4 });
    for (const [lat, lon] of [["", "1"], ["91", "0"], ["0", "181"], ["a", "0"], [undefined, "0"]]) {
      expect(lirePosition(lat, lon)).toBeNull();
    }
  });

  it("mesure la distance entre deux positions, antiméridien compris", () => {
    expect(distanceKm({ lat: 0, lon: 0 }, { lat: 0, lon: 0 })).toBe(0);
    expect(distanceKm({ lat: 0, lon: 179.5 }, { lat: 0, lon: -179.5 })).toBeCloseTo(111.2, 1);
  });

  it("traduit la réponse météo et signale les dangers", () => {
    const releve = lireReleve(reponse);
    expect(releve?.actuel).toMatchObject({ temperature: 26.7, humidite: 26 });
    expect(alertes(releve!)).toEqual([
      "Orage annoncé (à partir de 22:00).",
      "Chaleur de 40 °C ou plus (à partir de 23:00).",
      "Vent de 50 km/h ou plus (à partir de 22:00).",
    ]);
  });

  it("ne signale rien par temps calme", () => {
    expect(alertes(lireReleve({ ...reponse, hourly: { time: [] } })!)).toEqual([]);
  });

  it("refuse une réponse incomplète", () => {
    for (const mauvaise of [null, {}, { ...reponse, hourly: {} }, { ...reponse, hourly: { time: ["x"] } }]) {
      expect(lireReleve(mauvaise)).toBeNull();
    }
  });
});
