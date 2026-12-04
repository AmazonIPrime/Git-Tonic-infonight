// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as osm from "@/lib/data/lieux-osm";
import { distanceMetres } from "@/lib/domain/trajet";
import { MAX_CORPS_OCTETS } from "@/lib/domain/decoupage-entree";
import { POST } from "./route";

vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), connection: vi.fn() }));
vi.mock("@/lib/data/lieux-osm", () => ({ rechercherLieuxCouloir: vi.fn() }));

const requete = (corps: unknown) =>
  new NextRequest("https://app.test/api/geo/decouper", {
    method: "POST",
    body: typeof corps === "string" ? corps : JSON.stringify(corps),
    headers: { "Content-Type": "application/json" },
  });

/** Route droite vers le sud : un point tous les 1,1 km environ (0,01°), 60 points. */
const route = (altitude?: number | null) =>
  Array.from({ length: 60 }, (_, i) => ({ lat: -24 - i * 0.01, lon: 15.5, ...(altitude === undefined ? {} : { altitude }) }));

const altitudesPlates = (url: URL | string) => {
  const n = (new URL(String(url)).searchParams.get("latitude") ?? "").split(",").length;
  return Promise.resolve(Response.json({ elevation: Array.from({ length: n }, () => 800) }));
};

const camp = { id: "node/1", nom: "Camping de test", type: "camping" as const, lat: -24.3, lon: 15.505, source: "OpenStreetMap" as const, nonVerifie: false, eauPotable: false };
const resultatLieux = (extra: Partial<osm.ResultatLieuxCouloir> = {}): osm.ResultatLieuxCouloir => ({
  lieux: [{ ...camp, distanceDepuisDepartM: 33_000, ecartRouteM: 500 }],
  tuiles: 2,
  tuilesNonChargees: 0,
  tuilesPerimees: 0,
  complet: true,
  message: null,
  source: "OSM",
  ...extra,
});

type Corps = { journees: { index: number; finM: number; distanceM: number }[]; etapes: { nom: string; sansLieu: boolean; choix: { positionM: number } | null }[]; avertissement: string | null; source: string };

describe("POST /api/geo/decouper", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(osm.rechercherLieuxCouloir).mockResolvedValue(resultatLieux());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each([
    ["un corps illisible", "pas du json"],
    ["un seul point", { points: route().slice(0, 1) }],
    ["un point invalide", { points: [...route().slice(0, 3), { lat: 200, lon: 0 }] }],
    ["des heures invalides", { points: route(), maxHeuresParJour: "six" }],
    ["une altitude impossible (durée infinie sinon)", { points: [{ lat: -24, lon: 15, altitude: 0 }, { lat: -24.001, lon: 15, altitude: 1e7 }, { lat: -24.002, lon: 15, altitude: 0 }] }],
    ["un corps de plus de 400 Ko", { points: route(), remplissage: "x".repeat(MAX_CORPS_OCTETS) }],
    ["trop de points", { points: Array.from({ length: 2001 }, (_, i) => ({ lat: -24 - i * 1e-5, lon: 15 })) }],
  ])("refuse %s par un 400, sans appeler de source", async (_nom, corps) => {
    const appel = vi.fn();
    vi.stubGlobal("fetch", appel);
    const r = await POST(requete(corps));
    expect(r.status).toBe(400);
    expect(await r.json()).toHaveProperty("erreur");
    expect(appel).not.toHaveBeenCalled();
    expect(osm.rechercherLieuxCouloir).not.toHaveBeenCalled();
  });

  it("découpe un long trajet, demande les altitudes manquantes et pose le lieu OSM réel", async () => {
    const appel = vi.fn().mockImplementation(altitudesPlates);
    vi.stubGlobal("fetch", appel);
    const r = await POST(requete({ points: route(), maxHeuresParJour: 6 }));
    expect(r.status).toBe(200);
    const corps = (await r.json()) as Corps;
    expect(corps.journees.length).toBeGreaterThanOrEqual(2);
    expect(corps.etapes).toHaveLength(corps.journees.length - 1);
    expect(corps.etapes[0].nom).toBe("Camping de test");
    expect(corps.etapes[0].sansLieu).toBe(false);
    expect(corps.avertissement).toBeNull();
    expect(corps.source).toContain("OpenStreetMap");
    expect(appel).toHaveBeenCalledTimes(1);
    expect(osm.rechercherLieuxCouloir).toHaveBeenCalledTimes(1);
  });

  it("n'appelle pas Open-Meteo quand toutes les altitudes sont données", async () => {
    const appel = vi.fn();
    vi.stubGlobal("fetch", appel);
    const r = await POST(requete({ points: route(800) }));
    expect(r.status).toBe(200);
    expect(appel).not.toHaveBeenCalled();
  });

  it("échantillonne une route de plusieurs centaines de points pour les altitudes", async () => {
    const longue = Array.from({ length: 600 }, (_, i) => ({ lat: -24 - i * 0.001, lon: 15.5 }));
    const appel = vi.fn().mockImplementation(altitudesPlates);
    vi.stubGlobal("fetch", appel);
    const r = await POST(requete({ points: longue }));
    expect(r.status).toBe(200);
    expect(appel).toHaveBeenCalledTimes(2);
    const lat = (new URL(String(appel.mock.calls[0][0])).searchParams.get("latitude") ?? "").split(",");
    expect(lat).toHaveLength(100);
  });

  it("refuse un corps annoncé trop gros par Content-Length sans le lire", async () => {
    const r = await POST(new NextRequest("https://app.test/api/geo/decouper", { method: "POST", body: "{}", headers: { "content-length": String(MAX_CORPS_OCTETS + 1) } }));
    expect(r.status).toBe(400);
  });

  it("garde la géométrie entière de l'itinéraire : l'échantillon ne sert qu'aux altitudes", async () => {
    const longue = Array.from({ length: 600 }, (_, i) => ({ lat: -24 - i * 0.001, lon: 15.5 + Math.sin(i / 10) * 0.002 }));
    vi.stubGlobal("fetch", vi.fn().mockImplementation(altitudesPlates));
    const corps = (await (await POST(requete({ points: longue }))).json()) as Corps;
    const vue = vi.mocked(osm.rechercherLieuxCouloir).mock.calls[0]?.[0] ?? [];
    expect(vue.length).toBeGreaterThan(200);
    const distance = (pts: readonly { lat: number; lon: number }[]) => pts.slice(1).reduce((s, q, i) => s + distanceMetres(pts[i], q), 0);
    expect(corps.journees.reduce((s, j) => s + j.distanceM, 0)).toBeCloseTo(distance(longue), 0);
  });

  it("ne cherche des lieux que sur la partie du trajet qui reçoit des arrêts (8 au plus)", async () => {
    vi.stubGlobal("fetch", vi.fn());
    const tresLong = Array.from({ length: 400 }, (_, i) => ({ lat: -10 - i * 0.05, lon: 15.5, altitude: 100 }));
    await POST(requete({ points: tresLong }));
    const vue = vi.mocked(osm.rechercherLieuxCouloir).mock.calls[0]?.[0] ?? [];
    const distance = (pts: readonly { lat: number; lon: number }[]) => pts.slice(1).reduce((s, q, i) => s + distanceMetres(pts[i], q), 0);
    expect(distance(vue)).toBeLessThan(distance(tresLong) / 3);
    expect(distance(vue)).toBeGreaterThan(distance(tresLong) / 20);
  });

  it("les journées finissent là où les étapes sont posées, pas à la coupe idéale", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(altitudesPlates));
    const corps = (await (await POST(requete({ points: route() }))).json()) as Corps;
    expect(corps.etapes[0].choix).not.toBeNull();
    expect(corps.journees[0].finM).toBeCloseTo(corps.etapes[0].choix?.positionM ?? -1, 3);
    expect(corps.journees[0].distanceM).toBeCloseTo(corps.journees[0].finM, 3);
  });

  it("OSM indisponible : des bivouacs « Bivouac, km n » et l'avertissement, jamais une erreur", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(altitudesPlates));
    vi.mocked(osm.rechercherLieuxCouloir).mockResolvedValue(resultatLieux({ lieux: [], tuilesNonChargees: 2, complet: false, message: "x" }));
    const r = await POST(requete({ points: route() }));
    expect(r.status).toBe(200);
    const corps = (await r.json()) as Corps;
    expect(corps.etapes.length).toBeGreaterThan(0);
    expect(corps.etapes.every((e) => e.sansLieu && /^Bivouac, km \d+$/.test(e.nom))).toBe(true);
    expect(corps.avertissement).toContain("Lieux indisponibles");
  });

  it("une exception de la recherche de lieux donne les mêmes bivouacs, pas un 500", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(altitudesPlates));
    vi.mocked(osm.rechercherLieuxCouloir).mockRejectedValue(new Error("base absente"));
    const r = await POST(requete({ points: route() }));
    expect(r.status).toBe(200);
    const corps = (await r.json()) as Corps;
    expect(corps.etapes.every((e) => e.sansLieu)).toBe(true);
    expect(corps.avertissement).toContain("Lieux indisponibles");
  });

  it("couloir partiellement couvert : garde les lieux trouvés et reprend le message de la couche OSM", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(altitudesPlates));
    vi.mocked(osm.rechercherLieuxCouloir).mockResolvedValue(resultatLieux({ tuilesNonChargees: 1, complet: false, message: "Une partie du couloir n'a pas pu être chargée." }));
    const corps = (await (await POST(requete({ points: route() }))).json()) as Corps;
    expect(corps.etapes[0].nom).toBe("Camping de test");
    expect(corps.avertissement).toBe("Une partie du couloir n'a pas pu être chargée.");
  });

  it("trajet d'une journée : aucune étape, aucune recherche de lieux", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(altitudesPlates));
    const r = await POST(requete({ points: route().slice(0, 10) }));
    const corps = (await r.json()) as Corps;
    expect(corps.journees).toHaveLength(1);
    expect(corps.etapes).toEqual([]);
    expect(corps.avertissement).toBeNull();
    expect(osm.rechercherLieuxCouloir).not.toHaveBeenCalled();
  });

  it("altitudes indisponibles : le dit, sans inventer de dénivelé", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
    const corps = (await (await POST(requete({ points: route() }))).json()) as Corps;
    expect(corps.avertissement).toContain("Altitudes indisponibles");
    expect(corps.journees.length).toBeGreaterThanOrEqual(2);
  });

  it("signale les étapes en trop (plus de 8 coupes)", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(altitudesPlates));
    const tresLong = Array.from({ length: 400 }, (_, i) => ({ lat: -10 - i * 0.05, lon: 15.5, altitude: 100 }));
    const corps = (await (await POST(requete({ points: tresLong }))).json()) as Corps;
    expect(corps.etapes).toHaveLength(8);
    expect(corps.avertissement).toContain("8 au plus");
  });
});
