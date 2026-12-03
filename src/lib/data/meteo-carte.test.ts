// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { lieuOpenMeteo } from "@/test/meteo-carte";
import { DUREE_CACHE_MS, obtenirGrilleMeteo, viderCacheMeteo } from "./meteo-carte";

const grille = { pas: 0.1, points: [{ lat: -24.75, lon: 15.35 }, { lat: -24.65, lon: 15.35 }] };
const T0 = Date.parse("2026-12-03T12:00:00Z");

function reponses(...corps: unknown[]) {
  const appel = vi.fn<typeof fetch>();
  for (const c of corps) {
    if (c instanceof Error) appel.mockRejectedValueOnce(c);
    else appel.mockResolvedValueOnce(c instanceof Response ? c : Response.json(c));
  }
  return appel;
}

describe("obtenirGrilleMeteo", () => {
  beforeEach(() => viderCacheMeteo());

  it("demande toutes les mailles en une requête et date chaque relevé", async () => {
    const appel = reponses([lieuOpenMeteo({ temperature: 31 }), lieuOpenMeteo({ temperature: 33 })]);
    const r = await obtenirGrilleMeteo(grille, { fetch: appel, maintenant: () => T0, url: "https://meteo.test/v1/forecast" });
    const url = String(appel.mock.calls[0][0]);
    expect(url).toContain("https://meteo.test/v1/forecast?latitude=-24.75%2C-24.65&longitude=15.35%2C15.35");
    expect(url).toContain("current=temperature_2m%2Capparent_temperature");
    expect(r).toMatchObject({ pas: 0.1, manquants: 0, enDirect: true });
    expect(r.points.map((p) => p.temperature)).toEqual([31, 33]);
    expect(r.points[0]).toMatchObject({ lat: -24.75, lon: 15.35, recuLe: "2026-12-03T12:00:00.000Z" });
  });

  it("sert le cache pendant 5 minutes puis redemande", async () => {
    const appel = reponses([lieuOpenMeteo(), lieuOpenMeteo()], [lieuOpenMeteo({ temperature: 40 }), lieuOpenMeteo()]);
    await obtenirGrilleMeteo(grille, { fetch: appel, maintenant: () => T0 });
    await obtenirGrilleMeteo(grille, { fetch: appel, maintenant: () => T0 + DUREE_CACHE_MS - 1 });
    expect(appel).toHaveBeenCalledTimes(1);
    expect(String(appel.mock.calls[0][0])).toContain("https://api.open-meteo.com/v1/forecast");
    const r = await obtenirGrilleMeteo(grille, { fetch: appel, maintenant: () => T0 + DUREE_CACHE_MS });
    expect(appel).toHaveBeenCalledTimes(2);
    expect(r.points[0].temperature).toBe(40);
  });

  it("ne demande que les mailles absentes du cache", async () => {
    const appel = reponses(lieuOpenMeteo(), lieuOpenMeteo());
    await obtenirGrilleMeteo({ pas: 0.1, points: [grille.points[0]] }, { fetch: appel, maintenant: () => T0 });
    await obtenirGrilleMeteo(grille, { fetch: appel, maintenant: () => T0 });
    expect(String(appel.mock.calls[1][0])).toContain("latitude=-24.65&longitude=15.35");
  });

  it("garde le dernier relevé réel quand la source tombe, sinon laisse la maille vide", async () => {
    const appel = reponses(lieuOpenMeteo({ temperature: 35 }), new Error("hors ligne"), new Response("", { status: 500 }));
    await obtenirGrilleMeteo({ pas: 0.1, points: [grille.points[0]] }, { fetch: appel, maintenant: () => T0 });
    const r = await obtenirGrilleMeteo(grille, { fetch: appel, maintenant: () => T0 + DUREE_CACHE_MS });
    expect(r).toMatchObject({ enDirect: false, manquants: 1 });
    expect(r.points).toHaveLength(1);
    expect(r.points[0]).toMatchObject({ temperature: 35, recuLe: "2026-12-03T12:00:00.000Z" });
    viderCacheMeteo();
    expect(await obtenirGrilleMeteo(grille, { fetch: appel, maintenant: () => T0 })).toMatchObject({ points: [], manquants: 2, enDirect: false });
  });

  it("ignore une maille incomplète dans la réponse", async () => {
    const r = await obtenirGrilleMeteo(grille, { fetch: reponses([lieuOpenMeteo(), { current: {} }]), maintenant: () => T0 });
    expect(r).toMatchObject({ manquants: 1, enDirect: true });
  });
});
