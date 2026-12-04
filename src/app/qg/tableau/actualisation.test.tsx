import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { INTERVALLE_ETAT_QG_MS } from "@/lib/domain/qg-contrat";
import { ROUTE_ETAT, plusRecent, useEtatQg, useSecondeCourante } from "./actualisation";
import { etatDeTest } from "./etat-de-test";

const PLUS_TARD = "2026-12-04T01:00:15.000Z";
const fetchFaux = vi.fn();

function reponse(corps: unknown, ok = true) {
  return { ok, status: ok ? 200 : 500, json: async () => corps } as Response;
}

async function attendre() {
  await act(async () => {});
}

describe("rafraîchissement de l'état du QG", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", fetchFaux);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    fetchFaux.mockReset();
  });

  it("compare les états à leur date de génération", () => {
    expect(plusRecent(etatDeTest({ genereLe: PLUS_TARD }), etatDeTest())).toBe(true);
    expect(plusRecent(etatDeTest(), etatDeTest({ genereLe: PLUS_TARD }))).toBe(false);
  });

  it("relit l'état toutes les 15 s, sans cache", async () => {
    fetchFaux.mockResolvedValue(reponse(etatDeTest({ genereLe: PLUS_TARD, raison: "relu" })));
    const { result } = renderHook(() => useEtatQg(etatDeTest()));
    expect(fetchFaux).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(INTERVALLE_ETAT_QG_MS));
    await attendre();
    expect(fetchFaux).toHaveBeenCalledWith(ROUTE_ETAT, expect.objectContaining({ cache: "no-store" }));
    expect(result.current.etat.raison).toBe("relu");
    expect(result.current.horsLigne).toBe(false);
  });

  it("relit au retour sur l'onglet et au retour du réseau", async () => {
    fetchFaux.mockResolvedValue(reponse(etatDeTest()));
    let visibilite: DocumentVisibilityState = "hidden";
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => visibilite });
    renderHook(() => useEtatQg(etatDeTest()));
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    expect(fetchFaux).not.toHaveBeenCalled();
    visibilite = "visible";
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    act(() => globalThis.dispatchEvent(new Event("online")));
    await attendre();
    expect(fetchFaux).toHaveBeenCalledTimes(2);
    Reflect.deleteProperty(document, "visibilityState");
  });

  it("passe hors ligne en gardant la dernière donnée, sur erreur réseau ou serveur", async () => {
    fetchFaux.mockRejectedValueOnce(new Error("hors ligne")).mockResolvedValueOnce(reponse({}, false));
    const { result } = renderHook(() => useEtatQg(etatDeTest({ raison: "dernière" })));
    await act(() => result.current.relire());
    expect(result.current.horsLigne).toBe(true);
    expect(result.current.etat.raison).toBe("dernière");
    await act(() => result.current.relire());
    expect(result.current.horsLigne).toBe(true);
  });

  it("ignore une réponse lente partie avant une réponse déjà appliquée", async () => {
    let resoudreLente: (r: Response) => void = () => {};
    fetchFaux
      .mockImplementationOnce(() => new Promise<Response>((r) => (resoudreLente = r)))
      .mockResolvedValueOnce(reponse(etatDeTest({ genereLe: PLUS_TARD, raison: "fraîche" })));
    const { result } = renderHook(() => useEtatQg(etatDeTest()));
    let lente: Promise<void> = Promise.resolve();
    act(() => {
      lente = result.current.relire();
    });
    await act(() => result.current.relire());
    resoudreLente(reponse(etatDeTest({ genereLe: "2026-12-04T01:00:20.000Z", raison: "lente" })));
    await act(() => lente);
    expect(result.current.etat.raison).toBe("fraîche");
  });

  it("n'adopte un état serveur plus vieux que celui affiché", async () => {
    fetchFaux.mockResolvedValue(reponse(etatDeTest({ genereLe: "2026-12-04T00:00:00.000Z", raison: "ancienne" })));
    const { result } = renderHook(() => useEtatQg(etatDeTest({ raison: "actuelle" })));
    await act(() => result.current.relire());
    expect(result.current.etat.raison).toBe("actuelle");
  });

  it("adopte l'état renvoyé par refresh() après une action s'il est plus récent", () => {
    const { result, rerender } = renderHook(({ e }) => useEtatQg(e), { initialProps: { e: etatDeTest({ raison: "avant" }) } });
    rerender({ e: etatDeTest({ genereLe: PLUS_TARD, raison: "après" }) });
    expect(result.current.etat.raison).toBe("après");
    rerender({ e: etatDeTest({ genereLe: "2026-12-04T00:00:00.000Z", raison: "vieux" }) });
    expect(result.current.etat.raison).toBe("après");
  });

  it("donne la seconde courante et avance avec elle", () => {
    vi.setSystemTime(new Date("2026-12-04T01:00:00.000Z"));
    const { result } = renderHook(() => useSecondeCourante());
    const depart = result.current as number;
    act(() => vi.advanceTimersByTime(3000));
    expect(result.current).toBe(depart + 3);
  });
});
