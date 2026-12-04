import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { pointMeteo } from "@/test/meteo-carte";
import { doitRedemander, requeteMeteo, useMeteoVue, zoneDemandee } from "./meteo-vue";

const vue = { nord: -24.7, sud: -24.72, est: 15.32, ouest: 15.3 };
const grille = (enDirect = true) => ({ pas: 0.1, points: [pointMeteo(-24.75, 15.35)], manquants: 0, enDirect });

afterEach(() => vi.unstubAllGlobals());

describe("requeteMeteo", () => {
  it("demande la vue au serveur de l'appli, en URL relative", () => {
    expect(requeteMeteo(vue)).toBe("/api/meteo/carte?nord=-24.7000&sud=-24.7200&est=15.3200&ouest=15.3000");
  });
});

describe("zone demandée", () => {
  const large = { nord: 0, sud: -10, est: 20, ouest: 10 };

  it("élargit la vue d'un quart de chaque côté quand les mailles restent aussi fines, sans sortir du monde", () => {
    // Vue de 0,4° × 0,2° : mailles de 0,1° avec ou sans marge.
    const z = zoneDemandee({ nord: 0.2, sud: 0, est: 0.4, ouest: 0 });
    expect(z.nord).toBeCloseTo(0.25);
    expect(z.sud).toBeCloseTo(-0.05);
    expect(z.est).toBeCloseTo(0.5);
    expect(z.ouest).toBeCloseTo(-0.1);
    // Vue trop large pour la météo (pas de grille) : la marge ne change rien aux mailles, on reste dans le monde.
    expect(zoneDemandee({ nord: 84, sud: -84, est: 179, ouest: -179 })).toEqual({ nord: 85, sud: -85, est: 180, ouest: -180 });
  });

  it("réduit la marge plutôt que d'espacer les mailles", () => {
    // Vue de 10° × 10° : 5 × 5 mailles de 2° ; un quart de chaque côté passerait à des mailles de 5°.
    const z = zoneDemandee(large);
    expect(z.nord - z.sud).toBeLessThan(15);
    expect(z.nord).toBeGreaterThanOrEqual(large.nord);
  });

  const elargie = { nord: 2.5, sud: -12.5, est: 22.5, ouest: 7.5 };

  it("ne redemande rien tant que la vue reste dans la zone et que le zoom bouge peu", () => {
    const zone = { bornes: elargie, zoom: 8 };
    expect(doitRedemander(null, large, 8)).toBe(true);
    expect(doitRedemander(zone, { nord: 2, sud: -8, est: 22, ouest: 12 }, 8.9)).toBe(false);
  });

  it("redemande en sortant de la zone ou en changeant de zoom de plus d'un niveau", () => {
    const zone = { bornes: elargie, zoom: 8 };
    expect(doitRedemander(zone, { nord: 0, sud: -10, est: 24, ouest: 14 }, 8)).toBe(true);
    expect(doitRedemander(zone, large, 9.5)).toBe(true);
    expect(doitRedemander(zone, large, 6.5)).toBe(true);
  });
});

describe("useMeteoVue", () => {
  it("ne demande rien tant que la météo est inactive ou la vue inconnue", () => {
    const appel = vi.fn();
    vi.stubGlobal("fetch", appel);
    expect(renderHook(() => useMeteoVue(vue, false)).result.current).toEqual({ etat: "attente", grille: null });
    renderHook(() => useMeteoVue(null, true));
    expect(appel).not.toHaveBeenCalled();
  });

  it("charge la grille réelle puis ne redemande pas la même vue", async () => {
    const appel = vi.fn().mockResolvedValue(Response.json(grille()));
    vi.stubGlobal("fetch", appel);
    const { result, rerender } = renderHook(({ b }) => useMeteoVue(b, true), { initialProps: { b: vue } });
    await waitFor(() => expect(result.current.etat).toBe("ok"));
    expect(result.current.grille?.points).toHaveLength(1);
    rerender({ b: { ...vue } });
    await new Promise((r) => setTimeout(r, 600));
    expect(appel).toHaveBeenCalledTimes(1);
  });

  it("garde la dernière grille réelle quand le réseau tombe", async () => {
    const appel = vi.fn().mockResolvedValueOnce(Response.json(grille())).mockRejectedValueOnce(new TypeError("hors ligne"));
    vi.stubGlobal("fetch", appel);
    const { result, rerender } = renderHook(({ b }) => useMeteoVue(b, true), { initialProps: { b: vue } });
    await waitFor(() => expect(result.current.etat).toBe("ok"));
    rerender({ b: { ...vue, nord: -24.6 } });
    await waitFor(() => expect(result.current.etat).toBe("hors-ligne"));
    expect(result.current.grille?.points).toHaveLength(1);
  });

  it("efface la grille quand la vue devient trop large", async () => {
    const appel = vi
      .fn()
      .mockResolvedValueOnce(Response.json(grille()))
      .mockResolvedValueOnce(Response.json({ erreur: "trop grande" }, { status: 422 }));
    vi.stubGlobal("fetch", appel);
    const { result, rerender } = renderHook(({ b }) => useMeteoVue(b, true), { initialProps: { b: vue } });
    await waitFor(() => expect(result.current.etat).toBe("ok"));
    expect(result.current.grille?.points).toHaveLength(1);
    rerender({ b: { ...vue, nord: -20 } });
    await waitFor(() => expect(result.current.etat).toBe("trop-large"));
    expect(result.current.grille).toBeNull();
  });

  it.each([
    [Response.json({ erreur: "trop grande" }, { status: 422 }), "trop-large"],
    [new Response("", { status: 500 }), "erreur"],
    [Response.json(grille(false)), "hors-ligne"],
  ])("traduit la réponse du serveur en état", async (reponse, etat) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reponse));
    const { result } = renderHook(() => useMeteoVue(vue, true));
    await waitFor(() => expect(result.current.etat).toBe(etat));
  });
});
