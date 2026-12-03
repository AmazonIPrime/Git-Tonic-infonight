// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), connection: vi.fn() }));

const requete = (q: string) => new NextRequest(`https://app.test/api/geo/recherche?${q}`);
const windhoek = {
  type: "FeatureCollection",
  features: [{ type: "Feature", properties: { name: "Windhoek", state: "Khomas", country: "Namibie" }, geometry: { type: "Point", coordinates: [17.0772739, -22.5776104] } }],
};

describe("GET /api/geo/recherche", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("répond une liste vide sous 3 caractères, sans appeler la source", async () => {
    const appel = vi.fn();
    vi.stubGlobal("fetch", appel);
    for (const q of ["q=ab", ""]) {
      const r = await GET(requete(q));
      expect(r.status).toBe(200);
      expect(await r.json()).toEqual({ resultats: [] });
    }
    expect(appel).not.toHaveBeenCalled();
  });

  it("renvoie les lieux trouvés, classés près de la position fournie", async () => {
    const appel = vi.fn().mockResolvedValue(Response.json(windhoek));
    vi.stubGlobal("fetch", appel);
    const r = await GET(requete(`q=Windhoek&lat=${-22.500001234567891}&lon=${17.1}`));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ resultats: [{ nom: "Windhoek", detail: "Khomas, Namibie", lat: -22.5776104, lon: 17.0772739 }] });
    const url = new URL(String(appel.mock.calls[0][0]));
    expect(url.searchParams.get("lat")).toBe("-22.50");
  });

  it("ignore une position invalide au lieu de refuser la recherche", async () => {
    const appel = vi.fn().mockResolvedValue(Response.json(windhoek));
    vi.stubGlobal("fetch", appel);
    expect((await GET(requete("q=Windhoek&lat=abc&lon=17.1"))).status).toBe(200);
    expect(new URL(String(appel.mock.calls[0][0])).searchParams.has("lat")).toBe(false);
  });

  it("répond 502 sans détail si la source est en panne, et journalise l'erreur", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("connect ECONNREFUSED 10.0.0.1:443")));
    const r = await GET(requete("q=Windhoek"));
    expect(r.status).toBe(502);
    const corps = JSON.stringify(await r.json());
    expect(corps).toContain("erreur");
    expect(corps).not.toContain("ECONNREFUSED");
    expect(console.error).toHaveBeenCalled();
  });
});
