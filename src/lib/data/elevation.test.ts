// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { MAX_POINTS_PAR_REQUETE, recupererAltitudes } from "./elevation";

const reponse = (corps: unknown, ok = true) => ({ ok, json: async () => corps }) as Response;

describe("recupererAltitudes", () => {
  it("interroge l'API avec les coordonnées et renvoie les altitudes dans l'ordre", async () => {
    const requete = vi.fn(async () => reponse({ elevation: [820, 905.5] }));
    const altitudes = await recupererAltitudes([{ lat: -24.7, lon: 15.3 }, { lat: -24.71, lon: 15.31 }], requete);
    expect(altitudes).toEqual([820, 905.5]);
    const url = (requete.mock.calls[0] as unknown[])[0] as URL;
    expect(url.searchParams.get("latitude")).toBe("-24.70000,-24.71000");
    expect(url.searchParams.get("longitude")).toBe("15.30000,15.31000");
  });

  it("découpe en lots de 100 points", async () => {
    const requete = vi.fn(async (url: URL | RequestInfo) => {
      const n = new URL(String(url)).searchParams.get("latitude")!.split(",").length;
      return reponse({ elevation: Array.from({ length: n }, () => 1) });
    });
    const points = Array.from({ length: MAX_POINTS_PAR_REQUETE + 5 }, () => ({ lat: 0, lon: 0 }));
    expect(await recupererAltitudes(points, requete as typeof fetch)).toHaveLength(105);
    expect(requete).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["erreur HTTP", async () => reponse({}, false)],
    ["réponse incomplète", async () => reponse({ elevation: [1] })],
    ["panne réseau", async () => Promise.reject(new Error("hors ligne"))],
  ])("renvoie null sans inventer en cas de %s", async (_cas, impl) => {
    const altitudes = await recupererAltitudes([{ lat: 0, lon: 0 }, { lat: 1, lon: 1 }], vi.fn(impl) as typeof fetch);
    expect(altitudes).toEqual([null, null]);
  });

  it("garde null pour une valeur non numérique", async () => {
    expect(await recupererAltitudes([{ lat: 0, lon: 0 }, { lat: 1, lon: 1 }], async () => reponse({ elevation: [12, "x"] }))).toEqual([12, null]);
  });
});
