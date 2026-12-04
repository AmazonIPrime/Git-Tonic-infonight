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

  it.each(["", "de=-22.67,14.53", "a=-22.67,14.53", "de=abc&a=-22.67,14.53", "de=-22.67,14.53&a=95,14", "de=12,&a=-22.67,14.53"])(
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

  it("garde la ligne à vol d'oiseau sans réseau, altitudes signalées incomplètes", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
    const r = await GET(requete("de=-25.2,15.1&a=-25.05,15.25"));
    expect(r.status).toBe(200);
    const corps = (await r.json()) as { itineraire: { mode: string }; resume: { altitudesIncompletes: boolean } };
    expect(corps.itineraire.mode).toBe("vol-oiseau");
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
