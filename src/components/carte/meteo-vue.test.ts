import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { pointMeteo } from "@/test/meteo-carte";
import { requeteMeteo, useMeteoVue, vueAssezChangee } from "./meteo-vue";

const vue = { nord: -24.7, sud: -24.72, est: 15.32, ouest: 15.3 };
const grille = (enDirect = true) => ({ pas: 0.1, points: [pointMeteo(-24.75, 15.35)], manquants: 0, enDirect });

afterEach(() => vi.unstubAllGlobals());

describe("requeteMeteo", () => {
  it("demande la vue au serveur de l'appli, en URL relative", () => {
    expect(requeteMeteo(vue)).toBe("/api/meteo/carte?nord=-24.7000&sud=-24.7200&est=15.3200&ouest=15.3000");
  });
});

describe("vueAssezChangee", () => {
  const large = { nord: 0, sud: -10, est: 20, ouest: 10 };

  it("demande la première vue puis ignore les petits glissers", () => {
    expect(vueAssezChangee(null, large)).toBe(true);
    expect(vueAssezChangee(large, { ...large, est: 21, ouest: 11 })).toBe(false);
    expect(vueAssezChangee(large, { ...large, nord: 1, sud: -9 })).toBe(false);
  });

  it("redemande après un vrai déplacement ou un zoom", () => {
    expect(vueAssezChangee(large, { ...large, est: 23, ouest: 13 })).toBe(true);
    expect(vueAssezChangee(large, { nord: -4, sud: -6, est: 16, ouest: 14 })).toBe(true);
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
