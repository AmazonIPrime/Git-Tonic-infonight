import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { calculerGrille } from "@/lib/domain/meteo-carte";
import { pointMeteo } from "@/test/meteo-carte";
import { bornesDeLaMaille, chaleurDe, cleDeLaMaille, useChaleurPosition } from "./chaleur";

const ici = { lat: -24.73, lon: 15.31 };
// Maille 0,1° qui contient ici : centre (-24,75 ; 15,35)? lat -24,73 -> [-24,8 ; -24,7], lon 15,31 -> [15,3 ; 15,4].
const maille = (valeurs = {}) => pointMeteo(-24.75, 15.35, valeurs);

describe("chaleurDe", () => {
  it("donne le niveau et la température de la maille réelle qui contient la position", () => {
    const grille = { pas: 0.1, points: [pointMeteo(-24.65, 15.35), maille({ temperature: 44, humidite: 15, ressenti: 43 })] };
    expect(chaleurDe(grille, ici)).toEqual({ niveau: 3, libelle: "danger", temperatureC: 44 });
    expect(chaleurDe({ pas: 0.1, points: [maille({ temperature: 52, humidite: 10, ressenti: 50 })] }, ici)).toMatchObject({ niveau: 4, libelle: "danger extrême" });
    expect(chaleurDe({ pas: 0.1, points: [maille({ temperature: 24, humidite: 30, ressenti: 24 })] }, ici)).toMatchObject({ niveau: 0, libelle: "normal" });
  });

  it("ne donne rien sans grille, sans position, ou si la grille ne couvre pas la position", () => {
    expect(chaleurDe(null, ici)).toBeNull();
    expect(chaleurDe({ pas: 0.1, points: [maille()] }, null)).toBeNull();
    expect(chaleurDe({ pas: 0.1, points: [pointMeteo(-10, 20)] }, ici)).toBeNull();
  });
});

describe("maille de la position", () => {
  it("garde la même clé dans la même maille et des bornes qui n'en touchent aucune autre", () => {
    expect(cleDeLaMaille(ici)).toBe(cleDeLaMaille({ lat: -24.71, lon: 15.39 }));
    expect(cleDeLaMaille(ici)).not.toBe(cleDeLaMaille({ lat: -24.69, lon: 15.31 }));
    // Les bornes ne demandent que cette maille au service météo, dont le centre est celui de la maille de la position.
    const grille = calculerGrille(bornesDeLaMaille(cleDeLaMaille(ici)));
    expect(grille?.pas).toBeCloseTo(0.1, 10);
    expect(grille?.points).toEqual([{ lat: -24.75, lon: 15.35 }]);
  });
});

describe("useChaleurPosition", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("lit la maille de la position par le service météo de la carte, une seule fois par maille", async () => {
    const reponse = { pas: 0.1, points: [maille({ temperature: 46, humidite: 12, ressenti: 45 })], manquants: 0, enDirect: true };
    const appel = vi.fn().mockImplementation(() => Promise.resolve(Response.json(reponse)));
    vi.stubGlobal("fetch", appel);
    const { result, rerender } = renderHook(({ p }) => useChaleurPosition(p, true), { initialProps: { p: ici } });
    expect(result.current).toBeNull();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(600);
    });
    expect(appel).toHaveBeenCalledTimes(1);
    expect(String(appel.mock.calls[0][0])).toMatch(/^\/api\/meteo\/carte\?nord=-24\.7100&sud=-24\.7900&est=15\.3900&ouest=15\.3100$/);
    expect(result.current).toEqual({ niveau: 3, libelle: "danger", temperatureC: 46 });
    // Un pas de plus dans la même maille ne redemande rien.
    rerender({ p: { lat: -24.74, lon: 15.33 } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(600);
    });
    expect(appel).toHaveBeenCalledTimes(1);
  });

  it("ne demande rien tant que la navigation n'est pas active ou sans position", async () => {
    const appel = vi.fn();
    vi.stubGlobal("fetch", appel);
    const { result } = renderHook(() => useChaleurPosition(null, true));
    renderHook(() => useChaleurPosition(ici, false));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(appel).not.toHaveBeenCalled();
    expect(result.current).toBeNull();
  });
});
