// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fermerDb } from "@/lib/db/connexion";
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
});
