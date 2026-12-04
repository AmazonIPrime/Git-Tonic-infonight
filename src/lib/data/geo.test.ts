// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { distanceMetres } from "@/lib/domain/trajet";
import {
  calculerItineraire,
  LONGUEUR_MAX_REQUETE,
  MAX_POINTS_ITINERAIRE,
  nettoyerRequete,
  rechercherAdresse,
  resumerItineraire,
} from "./geo";

const photon = (features: unknown[]) => ({ type: "FeatureCollection", features });
const lieu = (name: string, coordinates = [17.0772739, -22.5776104]) => ({
  type: "Feature",
  properties: { name, state: "Khomas", country: "Namibie" },
  geometry: { type: "Point", coordinates },
});
const osrm = (coordinates: number[][], ecarts = [54.4, 70.5]) => ({
  code: "Ok",
  routes: [{ geometry: { type: "LineString", coordinates } }],
  waypoints: ecarts.map((distance) => ({ distance })),
});

const urlAppelee = (appel: ReturnType<typeof vi.fn>, n = 0) => new URL(String(appel.mock.calls[n][0]));
const initAppel = (appel: ReturnType<typeof vi.fn>, n = 0) => appel.mock.calls[n][1] as RequestInit & { headers: Record<string, string> };
const delaiDepasse = () => Promise.reject(new DOMException("Délai dépassé", "TimeoutError"));

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("nettoyerRequete", () => {
  it("retire les caractères de contrôle, réduit les espaces et borne la longueur", () => {
    expect(nettoyerRequete("  Sossus\u0000vlei\n\t lodge ​ ")).toBe("Sossus vlei lodge");
    expect(nettoyerRequete("a".repeat(500))).toHaveLength(LONGUEUR_MAX_REQUETE);
  });
});

describe("rechercherAdresse", () => {
  it("interroge Photon en français avec un délai et une identité générique", async () => {
    const appel = vi.fn().mockResolvedValue(Response.json(photon([lieu("Windhoek")])));
    const r = await rechercherAdresse(" Windhoek ", null, appel);
    expect(r).toEqual([{ nom: "Windhoek", detail: "Khomas, Namibie", lat: -22.5776104, lon: 17.0772739 }]);
    const url = urlAppelee(appel);
    expect(`${url.origin}${url.pathname}`).toBe("https://photon.komoot.io/api/");
    expect(Object.fromEntries(url.searchParams)).toEqual({ q: "Windhoek", limit: "10", lang: "fr" });
    const init = initAppel(appel);
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(init.headers["User-Agent"]).toBe("assistant-explorateur/0.1");
    expect(JSON.stringify(init.headers)).not.toContain("@");
  });

  it("classe près de l'explorateur avec une position arrondie au kilomètre", async () => {
    const appel = vi.fn().mockResolvedValue(Response.json(photon([])));
    await rechercherAdresse("Sossusvlei", { lat: -24.739472, lon: 15.292359 }, appel);
    expect(urlAppelee(appel).searchParams.get("lat")).toBe("-24.74");
    expect(urlAppelee(appel).searchParams.get("lon")).toBe("15.29");
  });

  it("n'appelle pas la source sous 3 caractères utiles", async () => {
    const appel = vi.fn();
    expect(await rechercherAdresse("  a\u0000\n ", null, appel)).toEqual([]);
    expect(await rechercherAdresse("ab", null, appel)).toEqual([]);
    expect(appel).not.toHaveBeenCalled();
  });

  it("lit l'URL de la source dans l'environnement, et garde le défaut si elle est vide", async () => {
    const appel = vi.fn().mockImplementation(() => Promise.resolve(Response.json(photon([]))));
    vi.stubEnv("GEO_RECHERCHE_URL", "https://photon.exemple.test/api/");
    await rechercherAdresse("Windhoek", undefined, appel);
    vi.stubEnv("GEO_RECHERCHE_URL", "");
    await rechercherAdresse("Windhoek", undefined, appel);
    expect(urlAppelee(appel, 0).host).toBe("photon.exemple.test");
    expect(urlAppelee(appel, 1).host).toBe("photon.komoot.io");
  });

  it("lève une erreur si la source répond en erreur, ne répond pas ou dépasse le délai", async () => {
    await expect(rechercherAdresse("Windhoek", null, vi.fn().mockResolvedValue(new Response("", { status: 503 })))).rejects.toThrow("503");
    await expect(rechercherAdresse("Windhoek", null, vi.fn().mockRejectedValue(new TypeError("fetch failed")))).rejects.toThrow();
    await expect(rechercherAdresse("Windhoek", null, vi.fn().mockImplementation(delaiDepasse))).rejects.toThrow();
  });
});

describe("calculerItineraire", () => {
  const swakop = { lat: -22.673664, lon: 14.530931 };
  const gare = { lat: -22.677786, lon: 14.53148 };
  const trace = [[14.530931, -22.673664], [14.532037, -22.67371], [14.531472, -22.677728], [14.53148, -22.677786]];

  it("renvoie l'itinéraire à pied OSRM, raccordé au départ et à l'arrivée réels", async () => {
    const appel = vi.fn().mockResolvedValue(Response.json(osrm(trace)));
    const it = await calculerItineraire({ lat: -22.6737, lon: 14.5309 }, gare, appel);
    expect(it.mode).toBe("pied");
    expect(it.source).toContain("OSRM");
    expect(it.points[0]).toEqual({ lat: -22.6737, lon: 14.5309 });
    expect(it.points[1]).toEqual(swakop);
    expect(it.points.at(-1)).toEqual(gare);
    const url = urlAppelee(appel);
    expect(url.pathname).toBe("/routed-foot/route/v1/driving/14.530900,-22.673700;14.531480,-22.677786");
    expect(Object.fromEntries(url.searchParams)).toEqual({ overview: "full", geometries: "geojson" });
    expect(initAppel(appel).signal).toBeInstanceOf(AbortSignal);
  });

  it("lit l'URL OSRM dans l'environnement, barre finale tolérée", async () => {
    vi.stubEnv("GEO_ITINERAIRE_URL", "https://osrm.exemple.test/foot/");
    const appel = vi.fn().mockResolvedValue(Response.json(osrm(trace)));
    await calculerItineraire(swakop, gare, appel);
    expect(urlAppelee(appel).href).toMatch(/^https:\/\/osrm\.exemple\.test\/foot\/route\/v1\/driving\/14\.530931,-22\.673664;/);
  });

  it("échantillonne un long tracé pour le navigateur", async () => {
    const long = Array.from({ length: 3000 }, (_, i) => [14.53 + i * 0.0001, -22.67]);
    const appel = vi.fn().mockResolvedValue(Response.json(osrm(long)));
    const it = await calculerItineraire({ lat: -22.67, lon: 14.53 }, { lat: -22.67, lon: 14.8299 }, appel);
    expect(it.mode).toBe("pied");
    expect(it.points).toHaveLength(MAX_POINTS_ITINERAIRE);
  });

  it("passe à vol d'oiseau dans le désert (points raccrochés à un sentier lointain)", async () => {
    const desert = osrm([[15.303102, -24.768733], [15.303102, -24.768733]], [51988.1, 31614.8]);
    const depart = { lat: -25.2, lon: 15.1 };
    const arrivee = { lat: -25.05, lon: 15.25 };
    const it = await calculerItineraire(depart, arrivee, vi.fn().mockResolvedValue(Response.json(desert)));
    expect(it.mode).toBe("vol-oiseau");
    expect(it.source).toContain("vol d'oiseau");
    expect(it.points[0]).toEqual(depart);
    expect(it.points.at(-1)).toEqual(arrivee);
    expect(it.points.length).toBeGreaterThan(2);
  });

  it("passe à vol d'oiseau pour une route plus de 3 fois plus longue que la ligne droite", async () => {
    const detour = osrm([[14.530931, -22.673664], [14.6, -22.5], [14.53148, -22.677786]]);
    const it = await calculerItineraire(swakop, gare, vi.fn().mockResolvedValue(Response.json(detour)));
    expect(it.mode).toBe("vol-oiseau");
  });

  it("passe à vol d'oiseau si OSRM est en erreur, injoignable, trop lent ou répond n'importe quoi", async () => {
    const pannes = [
      vi.fn().mockResolvedValue(Response.json({ code: "InvalidValue" }, { status: 400 })),
      vi.fn().mockRejectedValue(new TypeError("fetch failed")),
      vi.fn().mockImplementation(delaiDepasse),
      vi.fn().mockResolvedValue(new Response("<html>", { status: 200 })),
      vi.fn().mockResolvedValue(Response.json({ code: "NoRoute", routes: [] })),
    ];
    for (const panne of pannes) expect((await calculerItineraire(swakop, gare, panne)).mode).toBe("vol-oiseau");
    expect(console.error).toHaveBeenCalled();
  });

  it("n'interroge pas OSRM quand départ et arrivée sont confondus", async () => {
    const appel = vi.fn();
    const it = await calculerItineraire(swakop, swakop, appel);
    expect(appel).not.toHaveBeenCalled();
    expect(it).toMatchObject({ mode: "vol-oiseau", points: [swakop, swakop] });
  });
});

describe("resumerItineraire", () => {
  const depart = new Date("2026-12-04T05:00:00Z");

  it("calcule distance, dénivelé et durée avec les altitudes réelles, sur 100 points au plus", async () => {
    const points = Array.from({ length: 250 }, (_, i) => ({ lat: -24.7, lon: 15.3 + i * 0.001 }));
    const appel = vi.fn().mockImplementation((url: URL) => {
      const n = (url.searchParams.get("latitude") ?? "").split(",").length;
      return Promise.resolve(Response.json({ elevation: Array.from({ length: n }, (_, i) => 500 + (i % 2) * 10) }));
    });
    const r = await resumerItineraire(points, appel, depart);
    expect(appel).toHaveBeenCalledTimes(1);
    expect(urlAppelee(appel).searchParams.get("latitude")?.split(",")).toHaveLength(100);
    expect(r.distanceM).toBeCloseTo(distanceMetres(points[0], points.at(-1)!), 0);
    expect(r.deniveleMonteeM).toBe(500);
    expect(r.deniveleDescenteM).toBe(490);
    expect(r.dureeH).toBeGreaterThan(0);
    expect(r.altitudesIncompletes).toBe(false);
    expect(Object.keys(r).sort((a, b) => a.localeCompare(b))).toEqual(["altitudesIncompletes", "deniveleDescenteM", "deniveleMonteeM", "distanceM", "dureeH"]);
  });

  it("ramène la durée de l'échantillon à la longueur du tracé complet", async () => {
    // Zigzag de 201 points : l'échantillon de 100 points est plus court que le tracé complet.
    const points = Array.from({ length: 201 }, (_, i) => ({ lat: (i % 2) * 0.001, lon: i * 0.0005 }));
    const plat = vi.fn().mockImplementation(() => Promise.resolve(Response.json({ elevation: Array.from({ length: 100 }, () => 0) })));
    const complet = await resumerItineraire(points, plat, depart);
    expect(complet.distanceM).toBeCloseTo(distanceMetres(points[0], points[1]) * 200, 0);
    // Tobler sur terrain plat : 6·e^(-0,175) km/h.
    expect(complet.dureeH).toBeCloseTo(complet.distanceM / 1000 / (6 * Math.exp(-0.175)), 6);
  });

  it("signale des altitudes incomplètes si la source d'altitude ne répond pas", async () => {
    const r = await resumerItineraire([{ lat: 0, lon: 0 }, { lat: 0, lon: 0.01 }], vi.fn().mockImplementation(delaiDepasse), depart);
    expect(r.altitudesIncompletes).toBe(true);
    expect(r.deniveleMonteeM).toBe(0);
  });

  it("donne une durée nulle pour un itinéraire de longueur nulle", async () => {
    const p = { lat: -24.7, lon: 15.3 };
    const r = await resumerItineraire([p, p], vi.fn().mockResolvedValue(Response.json({ elevation: [500, 500] })), depart);
    expect(r).toMatchObject({ distanceM: 0, dureeH: 0 });
  });
});
