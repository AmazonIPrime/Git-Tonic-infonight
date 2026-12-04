// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fermerDb } from "@/lib/db/connexion";
import { alertes } from "@/lib/domain/cockpit";
import { obtenirMeteo } from "./cockpit";

const heure = { temperature_2m: 20, wind_speed_10m: 5, weather_code: 0 };
const reponse = {
  current: { time: "2026-12-03T21:15", relative_humidity_2m: 30, ...heure },
  hourly: { time: [], temperature_2m: [], wind_speed_10m: [], weather_code: [] },
};
const ici = { lat: 1, lon: 2 };

describe("données météo", () => {
  beforeEach(() => {
    process.env.DB_PATH = ":memory:";
  });
  afterEach(() => {
    fermerDb();
    delete process.env.DB_PATH;
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("ne renvoie rien sans réseau ni donnée enregistrée", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("hors ligne")));
    expect(await obtenirMeteo(ici)).toBeNull();
  });

  it("réutilise un relevé récent de la même position, puis rappelle la source", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const appel = vi.fn().mockImplementation(async () => Response.json(reponse));
    vi.stubGlobal("fetch", appel);
    await obtenirMeteo(ici);
    expect(await obtenirMeteo(ici)).toMatchObject({ enDirect: true });
    expect(appel).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(11 * 60 * 1000);
    await obtenirMeteo(ici);
    expect(appel).toHaveBeenCalledTimes(2);
  });

  it("garde la dernière donnée réelle quand la source tombe", async () => {
    const appel = vi.fn().mockResolvedValueOnce(Response.json(reponse)).mockResolvedValue(new Response("", { status: 500 }));
    vi.stubGlobal("fetch", appel);
    expect(await obtenirMeteo(ici)).toMatchObject({ enDirect: true, position: ici });
    expect(String(appel.mock.calls[0][0])).toContain("latitude=1&longitude=2");
    expect(await obtenirMeteo({ lat: 9, lon: 9 })).toMatchObject({ enDirect: false, position: ici });
  });

  it("hors ligne, écarte les heures terminées et ne conclut rien d'une prévision périmée", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const calme = { time: ["2026-12-03T21:00", "2026-12-03T22:00", "2026-12-03T23:00"], temperature_2m: [41, 20, 20], wind_speed_10m: [5, 5, 5], weather_code: [0, 0, 0] };
    const appel = vi.fn().mockResolvedValueOnce(Response.json({ ...reponse, hourly: calme })).mockRejectedValue(new Error("hors ligne"));
    vi.stubGlobal("fetch", appel);
    await obtenirMeteo(ici);

    vi.advanceTimersByTime(60 * 60 * 1000);
    const uneHeure = await obtenirMeteo(ici);
    expect(uneHeure?.releve.previsions.map((p) => p.heure.slice(11))).toEqual(["22:00", "23:00"]);
    expect(alertes(uneHeure!.releve)).toEqual([]);

    vi.advanceTimersByTime(24 * 60 * 60 * 1000);
    const lendemain = await obtenirMeteo(ici);
    expect(lendemain?.releve.previsions).toEqual([]);
    expect(alertes(lendemain!.releve)).toEqual(["Prévision périmée : aucun danger ne peut être exclu."]);
  });

  it("demande les mesures du jour et garde lever et coucher hors ligne, le jour même seulement", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-03T21:20:00Z"));
    const complete = {
      ...reponse,
      current: { ...reponse.current, apparent_temperature: 18, wind_gusts_10m: 12, uv_index: 0, visibility: 24000 },
      daily: { time: ["2026-12-03"], sunrise: ["2026-12-03T06:00"], sunset: ["2026-12-03T19:35"], temperature_2m_max: [38], relative_humidity_2m_min: [9] },
    };
    const appel = vi.fn().mockResolvedValueOnce(Response.json(complete)).mockRejectedValue(new Error("hors ligne"));
    vi.stubGlobal("fetch", appel);
    const direct = await obtenirMeteo(ici);
    const adresse = String(appel.mock.calls[0][0]);
    for (const variable of ["apparent_temperature", "wind_gusts_10m", "uv_index", "visibility", "sunrise", "sunset"]) expect(adresse).toContain(variable);
    expect(direct?.releve.actuel).toMatchObject({ ressentie: 18, rafales: 12, uv: 0, visibiliteM: 24000 });

    vi.advanceTimersByTime(11 * 60 * 1000);
    const secours = await obtenirMeteo(ici);
    expect(secours).toMatchObject({ enDirect: false, releve: { journee: { lever: "2026-12-03T06:00", coucher: "2026-12-03T19:35" } } });

    vi.advanceTimersByTime(24 * 60 * 60 * 1000);
    expect((await obtenirMeteo(ici))?.releve.journee).toBeNull();
  });
});
