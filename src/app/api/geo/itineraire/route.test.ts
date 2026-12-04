// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as geo from "@/lib/data/geo";
import { GET } from "./route";

vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), connection: vi.fn() }));

const requete = (q: string) => new NextRequest(`https://app.test/api/geo/itineraire?${q}`);

/** Fausse source : OSRM renvoie un chemin raisonnable, Open-Meteo des altitudes. */
function sources(url: URL | string) {
  const u = new URL(String(url));
  if (u.pathname.includes("/route/v1/")) {
    return Promise.resolve(
      Response.json({
        code: "Ok",
        routes: [{ geometry: { coordinates: [[14.530931, -22.673664], [14.532037, -22.67371], [14.53148, -22.677786]] } }],
        waypoints: [{ distance: 5 }, { distance: 8 }],
      }),
    );
  }
  const n = (u.searchParams.get("latitude") ?? "").split(",").length;
  return Promise.resolve(Response.json({ elevation: Array.from({ length: n }, (_, i) => 10 + i) }));
}

describe("GET /api/geo/itineraire", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each([
    "",
    "de=-22.67,14.53",
    "a=-22.67,14.53",
    "de=abc&a=-22.67,14.53",
    "de=-22.67,14.53&a=95,14",
    "de=12,&a=-22.67,14.53",
    "de=-22.67,14.53&a=-22.68,14.53&etapes=abc",
    "de=-22.67,14.53&a=-22.68,14.53&etapes=-22.675,14.535,Puits|-22.675,14.535,Puits",
  ])(
    "refuse des paramètres invalides (%s) sans appeler de source",
    async (q) => {
      const appel = vi.fn();
      vi.stubGlobal("fetch", appel);
      const r = await GET(requete(q));
      expect(r.status).toBe(400);
      expect(await r.json()).toHaveProperty("erreur");
      expect(appel).not.toHaveBeenCalled();
    },
  );

  it("renvoie l'itinéraire à pied et son résumé", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(sources));
    const r = await GET(requete(`de=${-22.673664},${14.530931}&a=${-22.677786123456789},${14.531480123456789}`));
    expect(r.status).toBe(200);
    const corps = (await r.json()) as { itineraire: { mode: string; points: unknown[] }; resume: Record<string, unknown> };
    expect(corps.itineraire.mode).toBe("pied");
    expect(corps.itineraire.points[0]).toEqual({ lat: -22.673664, lon: 14.530931 });
    expect(Object.keys(corps.resume).sort((a, b) => a.localeCompare(b))).toEqual(["altitudesIncompletes", "deniveleDescenteM", "deniveleMonteeM", "distanceM", "dureeH"]);
    expect(corps.resume.altitudesIncompletes).toBe(false);
    expect(corps.resume.deniveleMonteeM).toBeGreaterThan(0);
  });

  it("passe par les étapes et résume chaque tronçon, avec les manœuvres pour la navigation", async () => {
    const appel = vi.fn().mockImplementation((url: URL | string) => {
      const u = new URL(String(url));
      if (!u.pathname.includes("/route/v1/")) return sources(u);
      return Promise.resolve(
        Response.json({
          code: "Ok",
          routes: [
            {
              geometry: { coordinates: [[14.5301, -22.6701], [14.5349, -22.6749], [14.5301, -22.6799]] },
              legs: [
                { steps: [{ name: "Piste", maneuver: { type: "depart", location: [14.5301, -22.6701] } }, { name: "", maneuver: { type: "arrive", location: [14.5349, -22.6749] } }] },
                { steps: [{ name: "", maneuver: { type: "depart", location: [14.5349, -22.6749] } }, { name: "", maneuver: { type: "arrive", location: [14.5301, -22.6799] } }] },
              ],
            },
          ],
          waypoints: [{ distance: 15 }, { distance: 14 }, { distance: 15 }],
        }),
      );
    });
    vi.stubGlobal("fetch", appel);
    const r = await GET(requete("de=-22.67,14.53&a=-22.68,14.53&etapes=-22.675,14.535,Puits%20du%20col"));
    expect(r.status).toBe(200);
    expect(new URL(String(appel.mock.calls[0][0])).pathname).toContain("14.530000,-22.670000;14.535000,-22.675000;14.530000,-22.680000");
    const corps = (await r.json()) as {
      itineraire: { mode: string; points: { lat: number; lon: number }[] };
      resume: { distanceM: number };
      troncons: { mode: string; distanceM: number; dureeH: number }[];
      manoeuvres: { type: string }[];
    };
    expect(corps.itineraire.mode).toBe("pied");
    expect(corps.itineraire.points).toContainEqual({ lat: -22.675, lon: 14.535 });
    expect(corps.troncons.map((t) => t.mode)).toEqual(["pied", "pied"]);
    expect(corps.troncons[0].distanceM + corps.troncons[1].distanceM).toBeCloseTo(corps.resume.distanceM, 6);
    expect(corps.manoeuvres.map((m) => m.type)).toEqual(["depart", "arrive"]);
  });

  it("écarte une étape déjà atteinte (à moins de 10 m du départ ou de l'arrivée) au lieu de refuser", async () => {
    const appel = vi.fn().mockRejectedValue(new TypeError("fetch failed"));
    vi.stubGlobal("fetch", appel);
    const r = await GET(requete("de=-22.67,14.53&a=-22.68,14.53&etapes=-22.67005,14.53,Atteinte|-22.675,14.535,Puits"));
    expect(r.status).toBe(200);
    expect(new URL(String(appel.mock.calls[0][0])).pathname).toContain("14.530000,-22.670000;14.535000,-22.675000;14.530000,-22.680000");
    const corps = (await r.json()) as { troncons: unknown[] };
    expect(corps.troncons).toHaveLength(2);
  });

  it("garde la ligne à vol d'oiseau sans réseau, altitudes signalées incomplètes", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
    const r = await GET(requete("de=-25.2,15.1&a=-25.05,15.25"));
    expect(r.status).toBe(200);
    const corps = (await r.json()) as { itineraire: { mode: string }; resume: { altitudesIncompletes: boolean }; manoeuvres: unknown[] };
    expect(corps.itineraire.mode).toBe("vol-oiseau");
    expect(corps.manoeuvres).toEqual([]);
    expect(corps.resume.altitudesIncompletes).toBe(true);
  });

  it("répond 502 sans détail sur une erreur imprévue, et la journalise", async () => {
    vi.spyOn(geo, "calculerItineraire").mockRejectedValue(new Error("détail interne"));
    const r = await GET(requete("de=-25.2,15.1&a=-25.05,15.25"));
    expect(r.status).toBe(502);
    expect(JSON.stringify(await r.json())).not.toContain("détail interne");
    expect(console.error).toHaveBeenCalled();
  });
});
