import { describe, expect, it } from "vitest";
import { alertes, dangersMeteo, distanceKm, heureCourte, lirePosition, lireReleve, vieillir } from "./cockpit";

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

  it("lit les mesures facultatives et la journée, null quand la source ne les donne pas", () => {
    const releve = lireReleve({
      ...reponse,
      current: { ...reponse.current, apparent_temperature: 24.1, wind_gusts_10m: 31, uv_index: 0, visibility: null },
      daily: { time: ["2026-12-03"], sunrise: ["2026-12-03T06:00"], sunset: ["2026-12-03T19:35"], temperature_2m_max: [38.5], relative_humidity_2m_min: [9] },
    });
    expect(releve?.actuel).toMatchObject({ ressentie: 24.1, rafales: 31, uv: 0, visibiliteM: null });
    expect(releve?.journee).toEqual({
      date: "2026-12-03",
      lever: "2026-12-03T06:00",
      coucher: "2026-12-03T19:35",
      temperatureMax: 38.5,
      temperatureMin: null,
      humiditeMin: 9,
      humiditeMax: null,
      ventMax: null,
    });
  });

  it("n'invente ni mesure ni journée absentes de la réponse", () => {
    const releve = lireReleve(reponse);
    expect(releve?.actuel).toMatchObject({ ressentie: null, rafales: null, uv: null, visibiliteM: null });
    expect(releve?.journee).toBeNull();
  });

  it("donne la première heure de chaque danger", () => {
    expect(dangersMeteo(lireReleve(reponse)!)).toEqual([
      { type: "orage", heure: "2026-12-03T22:00" },
      { type: "chaleur", heure: "2026-12-03T23:00" },
      { type: "vent", heure: "2026-12-03T22:00" },
    ]);
    expect(heureCourte("2026-12-03T22:00")).toBe("22:00");
  });

  it("garde la journée d'aujourd'hui hors ligne et écarte celle de la veille", () => {
    const releve = lireReleve({ ...reponse, daily: { time: ["2026-12-03"], sunrise: ["2026-12-03T06:00"] } })!;
    expect(vieillir(releve, 60 * 60 * 1000).journee?.lever).toBe("2026-12-03T06:00");
    expect(vieillir(releve, 24 * 60 * 60 * 1000).journee).toBeNull();
    expect(vieillir({ ...releve, journee: undefined }, 0).journee).toBeNull();
  });
});
