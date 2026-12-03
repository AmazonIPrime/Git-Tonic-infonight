// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { viderCacheMeteo } from "@/lib/data/meteo-carte";
import { lieuOpenMeteo } from "@/test/meteo-carte";
import { GET } from "./route";

const requete = (q: string) => new NextRequest(`https://app.test/api/meteo/carte?${q}`);

describe("GET /api/meteo/carte", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    viderCacheMeteo();
  });

  it("refuse une vue invalide ou trop large sans appeler la source", async () => {
    const appel = vi.fn();
    vi.stubGlobal("fetch", appel);
    expect((await GET(requete("nord=1&sud=2&est=3&ouest=1"))).status).toBe(400);
    const large = await GET(requete("nord=80&sud=-80&est=180&ouest=-180"));
    expect(large.status).toBe(422);
    expect(await large.json()).toEqual({ erreur: "Zone trop grande : zoome pour afficher la météo." });
    expect(appel).not.toHaveBeenCalled();
  });

  it("renvoie la météo réelle de la grille", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(lieuOpenMeteo({ temperature: 38 }))));
    const r = await GET(requete("nord=-24.70&sud=-24.72&est=15.32&ouest=15.30"));
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ pas: 0.1, enDirect: true, points: [{ lat: -24.75, lon: 15.35, temperature: 38 }] });
  });
});
