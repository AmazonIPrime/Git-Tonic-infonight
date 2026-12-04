// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { creerEtape, type Etape } from "@/lib/domain/etapes";
import { ECART_ROUTE_MAX_M, longueurMetres } from "@/lib/domain/itineraire";
import { distanceMetres, type PointGps } from "@/lib/domain/trajet";
import {
  calculerItineraire,
  echantillonnerTroncons,
  LONGUEUR_MAX_REQUETE,
  MAX_POINTS_ITINERAIRE,
  nettoyerRequete,
  rechercherAdresse,
  resumerItineraire,
  resumerTroncons,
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
    const { itineraire: it } = await calculerItineraire({ lat: -22.6737, lon: 14.5309 }, gare, [], appel);
    expect(it.mode).toBe("pied");
    expect(it.source).toContain("OSRM");
    expect(it.points[0]).toEqual({ lat: -22.6737, lon: 14.5309 });
    expect(it.points[1]).toEqual(swakop);
    expect(it.points.at(-1)).toEqual(gare);
    const url = urlAppelee(appel);
    expect(url.pathname).toBe("/routed-foot/route/v1/driving/14.530900,-22.673700;14.531480,-22.677786");
    expect(Object.fromEntries(url.searchParams)).toEqual({ overview: "full", geometries: "geojson", steps: "true" });
    expect(initAppel(appel).signal).toBeInstanceOf(AbortSignal);
  });

  it("lit l'URL OSRM dans l'environnement, barre finale tolérée", async () => {
    vi.stubEnv("GEO_ITINERAIRE_URL", "https://osrm.exemple.test/foot/");
    const appel = vi.fn().mockResolvedValue(Response.json(osrm(trace)));
    await calculerItineraire(swakop, gare, [], appel);
    expect(urlAppelee(appel).href).toMatch(/^https:\/\/osrm\.exemple\.test\/foot\/route\/v1\/driving\/14\.530931,-22\.673664;/);
  });

  it("échantillonne un long tracé pour le navigateur", async () => {
    const long = Array.from({ length: 3000 }, (_, i) => [14.53 + i * 0.0001, -22.67]);
    const appel = vi.fn().mockResolvedValue(Response.json(osrm(long)));
    const { itineraire: it } = await calculerItineraire({ lat: -22.67, lon: 14.53 }, { lat: -22.67, lon: 14.8299 }, [], appel);
    expect(it.mode).toBe("pied");
    expect(it.points).toHaveLength(MAX_POINTS_ITINERAIRE);
  });

  it("passe à vol d'oiseau dans le désert (points raccrochés à un sentier lointain)", async () => {
    const desert = osrm([[15.303102, -24.768733], [15.303102, -24.768733]], [51988.1, 31614.8]);
    const depart = { lat: -25.2, lon: 15.1 };
    const arrivee = { lat: -25.05, lon: 15.25 };
    const { itineraire: it } = await calculerItineraire(depart, arrivee, [], vi.fn().mockResolvedValue(Response.json(desert)));
    expect(it.mode).toBe("vol-oiseau");
    expect(it.source).toContain("vol d'oiseau");
    expect(it.points[0]).toEqual(depart);
    expect(it.points.at(-1)).toEqual(arrivee);
    expect(it.points.length).toBeGreaterThan(2);
  });

  it("passe à vol d'oiseau pour une route plus de 3 fois plus longue que la ligne droite", async () => {
    const detour = osrm([[14.530931, -22.673664], [14.6, -22.5], [14.53148, -22.677786]]);
    const { itineraire: it } = await calculerItineraire(swakop, gare, [], vi.fn().mockResolvedValue(Response.json(detour)));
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
    for (const panne of pannes) expect((await calculerItineraire(swakop, gare, [], panne)).itineraire.mode).toBe("vol-oiseau");
    expect(console.error).toHaveBeenCalled();
  });

  it("n'interroge pas OSRM quand départ et arrivée sont confondus", async () => {
    const appel = vi.fn();
    const { itineraire: it } = await calculerItineraire(swakop, swakop, [], appel);
    expect(appel).not.toHaveBeenCalled();
    expect(it).toMatchObject({ mode: "vol-oiseau", points: [swakop, swakop] });
  });
});

/** Étape validée comme dans l'appli (coordonnées arrondies à 6 décimales, identifiant dérivé). */
function etape(lat: number, lon: number, nom: string): Etape {
  const r = creerEtape({ lat, lon, nom });
  if (!r.ok) throw new Error("étape de test invalide");
  return r.etape;
}

/** Manœuvre OSRM (steps=true). */
const pas = (type: string, location: number[], modifier?: string, name = "") => ({ name, maneuver: { type, location, modifier } });

/** Réponse OSRM complète : tracé, waypoints (écart et point de raccrochage), étapes de route par tronçon. */
const osrmComplet = (coordinates: number[][], waypoints: { distance: number; location: number[] }[], legs: unknown[] = []) => ({
  code: "Ok",
  routes: [{ geometry: { type: "LineString", coordinates }, legs }],
  waypoints,
});

const nombreDePoints = (url: URL) => url.pathname.split("/").at(-1)!.split(";").length;
const contient = (points: readonly PointGps[], p: PointGps) => points.some((q) => q.lat === p.lat && q.lon === p.lon);

describe("calculerItineraire avec étapes", () => {
  const depart = { lat: -22.67, lon: 14.53 };
  const puits = etape(-22.675, 14.535, "Puits");
  const arrivee = { lat: -22.68, lon: 14.53 };
  const trace = [[14.5301, -22.6701], [14.533, -22.673], [14.5349, -22.6749], [14.533, -22.678], [14.5301, -22.6799]];
  const raccroches = [
    { distance: 15, location: [14.5301, -22.6701] },
    { distance: 14, location: [14.5349, -22.6749] },
    { distance: 15, location: [14.5301, -22.6799] },
  ];
  const legs = [
    { steps: [pas("depart", [14.5301, -22.6701], undefined, "Piste A"), pas("turn", [14.533, -22.673], "left", "Piste B"), pas("arrive", [14.5349, -22.6749])] },
    { steps: [pas("depart", [14.5349, -22.6749]), pas("turn", [14.533, -22.678], "right"), pas("arrive", [14.5301, -22.6799])] },
  ];

  it("demande une seule route OSRM par toutes les étapes et la coupe en tronçons raccordés aux vrais points", async () => {
    const appel = vi.fn().mockResolvedValue(Response.json(osrmComplet(trace, raccroches, legs)));
    const r = await calculerItineraire(depart, arrivee, [puits], appel);
    expect(appel).toHaveBeenCalledTimes(1);
    expect(urlAppelee(appel).pathname).toBe("/routed-foot/route/v1/driving/14.530000,-22.670000;14.535000,-22.675000;14.530000,-22.680000");
    expect(r.itineraire).toMatchObject({ mode: "pied", source: expect.stringContaining("OSRM") });
    expect(r.itineraire.points[0]).toEqual(depart);
    expect(r.itineraire.points.at(-1)).toEqual(arrivee);
    expect(contient(r.itineraire.points, puits)).toBe(true);
    expect(r.troncons.map((t) => t.mode)).toEqual(["pied", "pied"]);
    expect(r.troncons[0].points[0]).toEqual(depart);
    expect(r.troncons[0].points.at(-1)).toEqual({ lat: puits.lat, lon: puits.lon });
    expect(r.troncons[1].points[0]).toEqual({ lat: puits.lat, lon: puits.lon });
    expect(r.troncons[1].points.at(-1)).toEqual(arrivee);
  });

  it("renvoie les manœuvres du trajet avec un seul départ et une seule arrivée", async () => {
    const appel = vi.fn().mockResolvedValue(Response.json(osrmComplet(trace, raccroches, legs)));
    const { manoeuvres } = await calculerItineraire(depart, arrivee, [puits], appel);
    expect(manoeuvres.map((m) => [m.type, m.modificateur, m.nom])).toEqual([
      ["depart", null, "Piste A"],
      ["turn", "left", "Piste B"],
      ["turn", "right", ""],
      ["arrive", null, ""],
    ]);
  });

  it("interroge OSRM pour une boucle qui revient au départ", async () => {
    const boucle = osrmComplet(
      [[14.5301, -22.6701], [14.5349, -22.6749], [14.5301, -22.6701]],
      [raccroches[0], raccroches[1], raccroches[0]],
    );
    const appel = vi.fn().mockResolvedValue(Response.json(boucle));
    const r = await calculerItineraire(depart, depart, [puits], appel);
    expect(appel).toHaveBeenCalledTimes(1);
    expect(r.itineraire.mode).toBe("pied");
    expect(r.itineraire.points[0]).toEqual(depart);
    expect(r.itineraire.points.at(-1)).toEqual(depart);
  });

  it("passe à vol d'oiseau les seuls tronçons d'une étape loin de tout chemin (trajet mixte, sans manœuvres)", async () => {
    const dune = etape(-22.69, 14.52, "Dune");
    const tard = { distance: 4200, location: [14.53, -22.68] };
    const json = osrmComplet([...trace, [14.53, -22.68]], [raccroches[0], raccroches[1], tard, raccroches[2]], legs);
    const r = await calculerItineraire(depart, arrivee, [puits, dune], vi.fn().mockResolvedValue(Response.json(json)));
    expect(r.troncons.map((t) => t.mode)).toEqual(["pied", "vol-oiseau", "vol-oiseau"]);
    expect(r.itineraire.mode).toBe("mixte");
    expect(r.itineraire.source).toContain("sur 1 tronçon sur 3");
    expect(r.itineraire.source).toContain("vol d'oiseau");
    expect(r.manoeuvres).toEqual([]);
    expect(contient(r.itineraire.points, dune)).toBe(true);
  });

  it("compte les tronçons à pied au pluriel dans la source d'un trajet mixte", async () => {
    const dune = etape(-22.69, 14.52, "Dune");
    const json = osrmComplet(trace, [raccroches[0], raccroches[1], raccroches[2], { distance: ECART_ROUTE_MAX_M + 100, location: [14.53, -22.68] }]);
    const r = await calculerItineraire(depart, arrivee, [puits, { ...dune }], vi.fn().mockResolvedValue(Response.json(json)));
    expect(r.troncons.map((t) => t.mode)).toEqual(["pied", "pied", "vol-oiseau"]);
    expect(r.itineraire.source).toContain("sur 2 tronçons sur 3");
  });

  it("juge le détour tronçon par tronçon", async () => {
    const detour = [[14.5301, -22.6701], [14.5349, -22.6749], [14.62, -22.6], [14.5301, -22.6799]];
    const json = osrmComplet(detour, raccroches);
    const r = await calculerItineraire(depart, arrivee, [puits], vi.fn().mockResolvedValue(Response.json(json)));
    expect(r.troncons.map((t) => t.mode)).toEqual(["pied", "vol-oiseau"]);
  });

  it("coupe aux étapes elles-mêmes quand OSRM ne donne pas de waypoints, et refuse des waypoints manquants", async () => {
    const sans = { code: "Ok", routes: [{ geometry: { coordinates: trace } }] };
    const r = await calculerItineraire(depart, arrivee, [puits], vi.fn().mockResolvedValue(Response.json(sans)));
    expect(r.troncons.map((t) => t.mode)).toEqual(["pied", "pied"]);
    const courts = osrmComplet(trace, [raccroches[0], raccroches[1]]);
    const r2 = await calculerItineraire(depart, arrivee, [puits], vi.fn().mockResolvedValue(Response.json(courts)));
    expect(r2.troncons.map((t) => t.mode)).toEqual(["pied", "vol-oiseau"]);
  });

  it("sans route par toutes les étapes, essaie chaque tronçon seul, en parallèle", async () => {
    const appel = vi.fn().mockImplementation((url: URL) => {
      const n = nombreDePoints(new URL(String(url)));
      if (n === 3) return Promise.resolve(Response.json({ code: "NoRoute", message: "Impossible route" }, { status: 400 }));
      const debut = new URL(String(url)).pathname.includes("14.530000,-22.670000;");
      return Promise.resolve(
        debut
          ? Response.json(osrmComplet(trace.slice(0, 3), [raccroches[0], raccroches[1]], [legs[0]]))
          : Response.json({ code: "NoRoute", routes: [] }, { status: 400 }),
      );
    });
    const r = await calculerItineraire(depart, arrivee, [puits], appel);
    expect(appel).toHaveBeenCalledTimes(3);
    expect(r.troncons.map((t) => t.mode)).toEqual(["pied", "vol-oiseau"]);
    expect(r.itineraire.mode).toBe("mixte");
  });

  it("garde les manœuvres des tronçons essayés un par un quand ils sont tous à pied", async () => {
    const appel = vi.fn().mockImplementation((url: URL) => {
      const u = new URL(String(url));
      if (nombreDePoints(u) === 3) return Promise.resolve(new Response("<html>", { status: 200 }));
      const debut = u.pathname.includes("14.530000,-22.670000;");
      const json = debut
        ? osrmComplet(trace.slice(0, 3), [raccroches[0], raccroches[1]], [legs[0]])
        : { code: "Ok", routes: [{ geometry: { coordinates: trace.slice(2) }, legs: [legs[1]] }] };
      return Promise.resolve(Response.json(json));
    });
    const r = await calculerItineraire(depart, arrivee, [puits], appel);
    expect(r.itineraire.mode).toBe("pied");
    expect(r.manoeuvres.map((m) => m.type)).toEqual(["depart", "turn", "turn", "arrive"]);
  });

  it("n'insiste pas quand OSRM est en panne : un seul appel, vol d'oiseau partout", async () => {
    const pannes = [
      vi.fn().mockRejectedValue(new TypeError("fetch failed")),
      vi.fn().mockResolvedValue(new Response("", { status: 503 })),
      vi.fn().mockResolvedValue(new Response("", { status: 429 })),
    ];
    for (const panne of pannes) {
      const r = await calculerItineraire(depart, arrivee, [puits], panne);
      expect(panne).toHaveBeenCalledTimes(1);
      expect(r.itineraire.mode).toBe("vol-oiseau");
      expect(r.troncons).toHaveLength(2);
      expect(contient(r.itineraire.points, puits)).toBe(true);
    }
  });

  it("échantillonne un long tracé sans perdre les étapes", async () => {
    const long = Array.from({ length: 3000 }, (_, i) => [14.53 + i * 0.0001, -22.67]);
    const fin = { lat: -22.67, lon: 14.8299 };
    const relais = etape(-22.67, 14.6301, "Relais");
    const json = osrmComplet(long, [
      { distance: 0, location: long[0] },
      { distance: 0, location: long[1001] },
      { distance: 0, location: long[2999] },
    ]);
    const r = await calculerItineraire({ lat: -22.67, lon: 14.53 }, fin, [relais], vi.fn().mockResolvedValue(Response.json(json)));
    expect(r.itineraire.mode).toBe("pied");
    expect(r.itineraire.points.length).toBeLessThanOrEqual(MAX_POINTS_ITINERAIRE);
    expect(r.itineraire.points.length).toBeGreaterThan(MAX_POINTS_ITINERAIRE - 10);
    expect(contient(r.itineraire.points, relais)).toBe(true);
    expect(r.troncons[0].points.length + r.troncons[1].points.length).toBeGreaterThan(3000);
  });
});

describe("echantillonnerTroncons", () => {
  const ligne = (n: number, lat: number) => Array.from({ length: n }, (_, i) => ({ lat, lon: i * 0.001 }));

  it("garde exactement max points pour un seul tronçon", () => {
    expect(echantillonnerTroncons([ligne(500, 0)], 100)[0]).toHaveLength(100);
  });

  it("répartit selon la taille, garde les bouts et ne dépasse pas max une fois recollé", () => {
    const troncons = [ligne(900, 0), ligne(5, 1), ligne(300, 2)];
    const r = echantillonnerTroncons(troncons, 100);
    expect(r.reduce((s, t) => s + t.length, 0) - (troncons.length - 1)).toBeLessThanOrEqual(100);
    expect(r[1].length).toBeGreaterThanOrEqual(2);
    expect(r[0].length).toBeGreaterThan(r[2].length);
    r.forEach((t, i) => {
      expect(t[0]).toEqual(troncons[i][0]);
      expect(t.at(-1)).toEqual(troncons[i].at(-1));
    });
  });
});

describe("resumerTroncons", () => {
  const depart = new Date("2026-12-04T05:00:00Z");
  const altitudesMontantes = () =>
    vi.fn().mockImplementation((url: URL) => {
      const lats = (url.searchParams.get("latitude") ?? "").split(",");
      return Promise.resolve(Response.json({ elevation: lats.map((_, i) => 500 + i) }));
    });

  it("résume chaque tronçon en un seul appel d'altitudes, le total est la somme des tronçons", async () => {
    const t1 = Array.from({ length: 300 }, (_, i) => ({ lat: -24.7, lon: 15.3 + i * 0.001 }));
    const t2 = Array.from({ length: 120 }, (_, i) => ({ lat: -24.7 + i * 0.001, lon: t1.at(-1)!.lon }));
    const appel = altitudesMontantes();
    const r = await resumerTroncons([t1, t2], appel, depart);
    expect(appel).toHaveBeenCalledTimes(1);
    expect(urlAppelee(appel).searchParams.get("latitude")!.split(",").length).toBeLessThanOrEqual(100);
    expect(r.troncons).toHaveLength(2);
    expect(r.troncons[0].distanceM).toBeCloseTo(longueurMetres(t1), 6);
    expect(r.troncons[1].distanceM).toBeCloseTo(longueurMetres(t2), 6);
    for (const cle of ["distanceM", "deniveleMonteeM", "deniveleDescenteM", "dureeH"] as const) {
      expect(r.resume[cle]).toBeCloseTo(r.troncons[0][cle] + r.troncons[1][cle], 6);
    }
    expect(r.troncons.every((t) => t.deniveleMonteeM > 0)).toBe(true);
    expect(r.resume.altitudesIncompletes).toBe(false);
  });

  it("signale des altitudes incomplètes dès qu'un tronçon en manque", async () => {
    const appel = vi.fn().mockResolvedValue(Response.json({ elevation: [10, 20, null, 30] }));
    const r = await resumerTroncons([[{ lat: 0, lon: 0 }, { lat: 0, lon: 0.01 }], [{ lat: 0, lon: 0.01 }, { lat: 0, lon: 0.02 }]], appel, depart);
    expect(r.troncons.map((t) => t.altitudesIncompletes)).toEqual([false, true]);
    expect(r.resume.altitudesIncompletes).toBe(true);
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
