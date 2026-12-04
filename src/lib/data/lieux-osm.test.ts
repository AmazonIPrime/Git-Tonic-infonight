// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fermerDb, getDb } from "@/lib/db/connexion";
import { cleTuile, tuilesCouloir } from "@/lib/domain/lieux-osm";
import { interrogerOverpass, MAX_REQUETES_EN_ATTENTE, MAX_TUILES_PAR_APPEL, PAUSE_APRES_ECHEC_MS, reinitialiserOverpass, rechercherLieuxCouloir, URL_OVERPASS_DEFAUT, URL_OVERPASS_SECOURS_DEFAUT, VALIDITE_CACHE_MS } from "./lieux-osm";

const MAINTENANT = new Date("2026-12-04T01:00:00Z");
const JOUR_MS = 24 * 3600 * 1000;

/** Route de test : ~50 km d'ouest en est à -24,5° (une seule rangée de tuiles avec 3 km de marge). */
const ROUTE = [{ lat: -24.6, lon: 15.55 }, { lat: -24.6, lon: 16.05 }];
const TUILES = tuilesCouloir(ROUTE, 3000).map(cleTuile);

const overpass = (elements: unknown[], extra: Record<string, unknown> = {}) => Response.json({ version: 0.6, elements, ...extra });
const camp = { type: "node", id: 697458191, lat: -24.6160946, lon: 15.9903184, tags: { name: "The Elegant Desert Lodge Campsite", tourism: "camp_site" } };
const puits = { type: "node", id: 4163662977, lat: -24.6037549, lon: 15.8208717, tags: { man_made: "water_well" } };
const horsCouloir = { type: "node", id: 1184402977, lat: -24.66, lon: 15.8032372, tags: { name: "Sossus Oasis Camp Site", tourism: "camp_site" } };

const tuilesEnBase = () =>
  getDb()
    .prepare("SELECT cle, lu_le, lieux FROM lieux_osm_tuiles ORDER BY cle")
    .all()
    .map((l) => ({ cle: String(l.cle), luLe: String(l.lu_le), lieux: JSON.parse(String(l.lieux)) as { id: string }[] }));

const urlAppelee = (appel: ReturnType<typeof vi.fn>, n = 0) => String(appel.mock.calls[n][0]);
const initAppel = (appel: ReturnType<typeof vi.fn>, n = 0) => appel.mock.calls[n][1] as RequestInit & { headers: Record<string, string> };

beforeEach(() => {
  reinitialiserOverpass();
  process.env.DB_PATH = ":memory:";
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  fermerDb();
  delete process.env.DB_PATH;
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("interrogerOverpass", () => {
  it("envoie la requête en POST au serveur principal, avec un délai et une identité générique", async () => {
    const appel = vi.fn().mockResolvedValue(overpass([camp]));
    const lieux = await interrogerOverpass([{ lat: -99, lon: 63 }], appel);
    expect(lieux?.map((l) => l.id)).toEqual(["node/697458191"]);
    expect(appel).toHaveBeenCalledTimes(1);
    expect(urlAppelee(appel)).toBe(URL_OVERPASS_DEFAUT);
    const init = initAppel(appel);
    expect(init.method).toBe("POST");
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(init.headers["User-Agent"]).toBe("assistant-explorateur/0.1");
    expect(JSON.stringify(init.headers)).not.toContain("@");
    const data = new URLSearchParams(String(init.body)).get("data");
    expect(data).toContain("(-24.75,15.75,-24.5,16)");
    expect(data).toMatch(/out center tags;$/);
  });

  it("bascule sur le serveur de secours quand le principal est saturé (502 en texte)", async () => {
    const appel = vi
      .fn()
      .mockResolvedValueOnce(new Response("# 502 Gateway Timeout\n\nThis Overpass API server is currently at capacity.", { status: 502 }))
      .mockResolvedValueOnce(overpass([puits]));
    const lieux = await interrogerOverpass([{ lat: -99, lon: 63 }], appel);
    expect(lieux?.map((l) => l.id)).toEqual(["node/4163662977"]);
    expect(urlAppelee(appel, 1)).toBe(URL_OVERPASS_SECOURS_DEFAUT);
  });

  it("bascule aussi sur un délai dépassé, un texte illisible ou une réponse en erreur ; null si les deux échouent", async () => {
    const delai = () => Promise.reject(new DOMException("Délai dépassé", "TimeoutError"));
    const nonJson = () => Promise.resolve(new Response("<html>maintenance</html>", { status: 200 }));
    const partielle = () => Promise.resolve(overpass([camp], { remark: "runtime error: Query run out of memory" }));
    // Chaque échec des deux serveurs déclenche une pause : on la lève entre deux cas.
    expect(await interrogerOverpass([{ lat: -99, lon: 63 }], vi.fn(delai))).toBeNull();
    reinitialiserOverpass();
    expect(await interrogerOverpass([{ lat: -99, lon: 63 }], vi.fn(nonJson))).toBeNull();
    reinitialiserOverpass();
    expect(await interrogerOverpass([{ lat: -99, lon: 63 }], vi.fn(partielle))).toBeNull();
    reinitialiserOverpass();
    const appel = vi.fn().mockImplementationOnce(partielle).mockResolvedValueOnce(overpass([camp]));
    expect((await interrogerOverpass([{ lat: -99, lon: 63 }], appel))?.length).toBe(1);
  });

  it("prend les adresses des serveurs dans l'environnement", async () => {
    vi.stubEnv("OVERPASS_URL", "https://overpass.exemple.test/api/interpreter");
    vi.stubEnv("OVERPASS_SECOURS_URL", "https://secours.exemple.test/api/interpreter");
    const appel = vi.fn().mockResolvedValueOnce(new Response("", { status: 429 })).mockResolvedValueOnce(overpass([]));
    await interrogerOverpass([{ lat: -99, lon: 63 }], appel);
    expect(urlAppelee(appel, 0)).toBe("https://overpass.exemple.test/api/interpreter");
    expect(urlAppelee(appel, 1)).toBe("https://secours.exemple.test/api/interpreter");
  });
});

describe("respect du service Overpass", () => {
  const tuile = (n: number) => [{ lat: -99 + n, lon: 63 }];

  it("la même requête en même temps n'est envoyée qu'une fois", async () => {
    const appel = vi.fn().mockImplementation(() => Promise.resolve(overpass([camp])));
    const [a, b] = await Promise.all([interrogerOverpass(tuile(0), appel), interrogerOverpass(tuile(0), appel)]);
    expect(appel).toHaveBeenCalledTimes(1);
    expect(a).toEqual(b);
  });

  it("des requêtes différentes passent l'une après l'autre, jamais en parallèle", async () => {
    let actives = 0;
    let maxActives = 0;
    const appel = vi.fn().mockImplementation(async () => {
      actives++;
      maxActives = Math.max(maxActives, actives);
      await new Promise((r) => setTimeout(r, 5));
      actives--;
      return overpass([]);
    });
    await Promise.all([0, 1, 2].map((n) => interrogerOverpass(tuile(n), appel)));
    expect(appel).toHaveBeenCalledTimes(3);
    expect(maxActives).toBe(1);
  });

  it(`au plus ${MAX_REQUETES_EN_ATTENTE} requêtes en file : la suivante est refusée tout de suite, sans appel réseau`, async () => {
    const appel = vi.fn().mockImplementation(() => new Promise((r) => setTimeout(() => r(overpass([])), 5)));
    const files = Array.from({ length: MAX_REQUETES_EN_ATTENTE + 2 }, (_, n) => interrogerOverpass(tuile(n), appel));
    const resultats = await Promise.all(files);
    expect(resultats.filter((r) => r === null)).toHaveLength(2);
    expect(appel).toHaveBeenCalledTimes(MAX_REQUETES_EN_ATTENTE);
  });

  it("après un échec des deux serveurs : aucune requête pendant la pause, puis reprise", async () => {
    const echec = vi.fn().mockResolvedValue(new Response("", { status: 502 }));
    expect(await interrogerOverpass(tuile(0), echec, MAINTENANT)).toBeNull();
    expect(echec).toHaveBeenCalledTimes(2);
    const intact = vi.fn().mockResolvedValue(overpass([camp]));
    expect(await interrogerOverpass(tuile(1), intact, new Date(MAINTENANT.getTime() + PAUSE_APRES_ECHEC_MS - 1))).toBeNull();
    expect(intact).not.toHaveBeenCalled();
    expect(await interrogerOverpass(tuile(1), intact, new Date(MAINTENANT.getTime() + PAUSE_APRES_ECHEC_MS))).toHaveLength(1);
  });

  it("le serveur principal en échec n'impose pas de pause quand le secours répond", async () => {
    const appel = vi.fn().mockResolvedValueOnce(new Response("", { status: 502 })).mockImplementation(() => Promise.resolve(overpass([camp])));
    expect(await interrogerOverpass(tuile(0), appel, MAINTENANT)).toHaveLength(1);
    expect(await interrogerOverpass(tuile(1), appel, MAINTENANT)).toHaveLength(1);
  });

  it("rechercherLieuxCouloir pendant la pause : zones non chargées, message, aucun appel réseau, cache périmé conservé", async () => {
    expect(await interrogerOverpass(tuile(0), vi.fn().mockResolvedValue(new Response("", { status: 429 })), MAINTENANT)).toBeNull();
    const appel = vi.fn();
    const r = await rechercherLieuxCouloir(ROUTE, 3000, appel, MAINTENANT);
    expect(appel).not.toHaveBeenCalled();
    expect(r.tuilesNonChargees).toBe(r.tuiles);
    expect(r.message).toContain("injoignables");
  });
});

describe("rechercherLieuxCouloir", () => {
  it("rend les lieux du couloir, classés le long de la route, et met chaque tuile en cache", async () => {
    const appel = vi.fn().mockResolvedValue(overpass([camp, puits, horsCouloir]));
    const r = await rechercherLieuxCouloir(ROUTE, 3000, appel, MAINTENANT);
    expect(r.lieux.map((l) => [l.id, l.nom, l.nonVerifie])).toEqual([
      ["node/4163662977", "Puits", true],
      ["node/697458191", "The Elegant Desert Lodge Campsite", false],
    ]);
    expect(r).toMatchObject({ tuiles: TUILES.length, tuilesNonChargees: 0, tuilesPerimees: 0, complet: true, message: null });
    expect(r.source).toContain("OpenStreetMap");
    expect(appel).toHaveBeenCalledTimes(1);
    const enBase = tuilesEnBase();
    expect(enBase.map((t) => t.cle).sort((a, b) => a.localeCompare(b))).toEqual([...TUILES].sort((a, b) => a.localeCompare(b)));
    expect(enBase.every((t) => t.luLe === MAINTENANT.toISOString())).toBe(true);
    // Le camp hors couloir reste en cache dans sa tuile (il servira à un autre trajet), une tuile vide aussi.
    expect(enBase.flatMap((t) => t.lieux.map((l) => l.id))).toContain("node/1184402977");
    expect(enBase.some((t) => t.lieux.length === 0)).toBe(true);
  });

  it("ne redemande pas une tuile fraîche", async () => {
    await rechercherLieuxCouloir(ROUTE, 3000, vi.fn().mockResolvedValue(overpass([camp])), MAINTENANT);
    const appel = vi.fn();
    const r = await rechercherLieuxCouloir(ROUTE, 3000, appel, new Date(MAINTENANT.getTime() + 6 * JOUR_MS));
    expect(appel).not.toHaveBeenCalled();
    expect(r.lieux.map((l) => l.id)).toEqual(["node/697458191"]);
    expect(r.complet).toBe(true);
  });

  it("redemande une tuile périmée et remplace son contenu", async () => {
    await rechercherLieuxCouloir(ROUTE, 3000, vi.fn().mockResolvedValue(overpass([camp])), MAINTENANT);
    const plusTard = new Date(MAINTENANT.getTime() + VALIDITE_CACHE_MS + 1);
    const appel = vi.fn().mockResolvedValue(overpass([puits]));
    const r = await rechercherLieuxCouloir(ROUTE, 3000, appel, plusTard);
    expect(appel).toHaveBeenCalledTimes(1);
    expect(r.lieux.map((l) => l.id)).toEqual(["node/4163662977"]);
    expect(tuilesEnBase().every((t) => t.luLe === plusTard.toISOString())).toBe(true);
  });

  it("ne demande que les tuiles manquantes", async () => {
    const court = [ROUTE[0], { lat: -24.6, lon: 15.6 }];
    await rechercherLieuxCouloir(court, 3000, vi.fn().mockResolvedValue(overpass([])), MAINTENANT);
    const dejaLues = new Set(tuilesEnBase().map((t) => t.cle));
    const appel = vi.fn().mockResolvedValue(overpass([camp]));
    await rechercherLieuxCouloir(ROUTE, 3000, appel, MAINTENANT);
    const data = new URLSearchParams(String(initAppel(appel).body)).get("data") ?? "";
    expect(data.match(/nwr/g)).toHaveLength(5 * (TUILES.length - dejaLues.size));
  });

  it("garde le cache périmé quand Overpass ne répond pas, sans rien écrire de l'échec", async () => {
    await rechercherLieuxCouloir(ROUTE, 3000, vi.fn().mockResolvedValue(overpass([camp])), MAINTENANT);
    const plusTard = new Date(MAINTENANT.getTime() + 8 * JOUR_MS);
    const panne = vi.fn().mockResolvedValue(new Response("at capacity", { status: 502 }));
    const r = await rechercherLieuxCouloir(ROUTE, 3000, panne, plusTard);
    expect(panne).toHaveBeenCalledTimes(2);
    expect(r.lieux.map((l) => l.id)).toEqual(["node/697458191"]);
    expect(r).toMatchObject({ tuilesNonChargees: 0, tuilesPerimees: TUILES.length, complet: false });
    expect(r.message).toContain("plus de 7 jours");
    expect(tuilesEnBase().every((t) => t.luLe === MAINTENANT.toISOString())).toBe(true);
  });

  it("dit ce qui manque quand Overpass ne répond pas et que rien n'est en cache", async () => {
    const r = await rechercherLieuxCouloir(ROUTE, 3000, vi.fn().mockRejectedValue(new TypeError("fetch failed")), MAINTENANT);
    expect(r).toMatchObject({ lieux: [], tuilesNonChargees: TUILES.length, complet: false });
    expect(r.message).toContain("injoignables");
    expect(tuilesEnBase()).toEqual([]);
  });

  it(`demande au plus ${MAX_TUILES_PAR_APPEL} tuiles par appel, dans l'ordre du trajet, et le dit`, async () => {
    const long = [{ lat: -24.6, lon: 13.0 }, { lat: -24.6, lon: 18.0 }];
    const toutes = tuilesCouloir(long, 3000).map(cleTuile);
    expect(toutes.length).toBeGreaterThan(MAX_TUILES_PAR_APPEL);
    const appel = vi.fn(() => Promise.resolve(overpass([])));
    const r = await rechercherLieuxCouloir(long, 3000, appel, MAINTENANT);
    expect(r.tuilesNonChargees).toBe(toutes.length - MAX_TUILES_PAR_APPEL);
    expect(r.message).toContain("trop long");
    expect(new Set(tuilesEnBase().map((t) => t.cle))).toEqual(new Set(toutes.slice(0, MAX_TUILES_PAR_APPEL)));
    // L'appel suivant charge la suite grâce au cache.
    const suite = await rechercherLieuxCouloir(long, 3000, appel, MAINTENANT);
    expect(suite.complet).toBe(true);
  });

  it("ne garde qu'une fois un lieu présent dans plusieurs réponses, et rien pour une route vide", async () => {
    const appel = vi.fn().mockResolvedValue(overpass([camp, camp, { ...camp, type: "way", center: { lat: camp.lat, lon: camp.lon } }]));
    const r = await rechercherLieuxCouloir(ROUTE, 3000, appel, MAINTENANT);
    expect(r.lieux.map((l) => l.id)).toEqual(["node/697458191", "way/697458191"]);
    const vide = await rechercherLieuxCouloir([], 3000, appel, MAINTENANT);
    expect(vide).toMatchObject({ lieux: [], tuiles: 0, complet: true });
    expect(appel).toHaveBeenCalledTimes(1);
  });
});
