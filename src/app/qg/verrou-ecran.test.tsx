import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useVerrouEcran } from "./verrou-ecran";

/** Sentinelle factice : le navigateur la libère quand la page passe en arrière-plan. */
class FausseSentinelle extends EventTarget {
  release = vi.fn(async () => undefined);
  liberer() {
    this.dispatchEvent(new Event("release"));
  }
}

let sentinelles: FausseSentinelle[] = [];
const request = vi.fn(async () => {
  const sentinelle = new FausseSentinelle();
  sentinelles.push(sentinelle);
  return sentinelle;
});
let visibilite: DocumentVisibilityState = "visible";

async function changerVisibilite(etat: DocumentVisibilityState) {
  visibilite = etat;
  await act(async () => document.dispatchEvent(new Event("visibilitychange")));
}

async function monter(actif = true) {
  const rendu = renderHook(({ a }) => useVerrouEcran(a), { initialProps: { a: actif } });
  await act(async () => {});
  return rendu;
}

describe("écran gardé allumé pendant la surveillance", () => {
  beforeEach(() => {
    sentinelles = [];
    visibilite = "visible";
    vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visibilite);
    vi.stubGlobal("navigator", { wakeLock: { request } });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    request.mockClear();
  });

  it("ne demande rien tant que la surveillance est arrêtée", async () => {
    const { result } = await monter(false);
    expect(result.current).toBe("attente");
    expect(request).not.toHaveBeenCalled();
  });

  it("garde l'écran allumé, puis le redemande au retour sur l'appli", async () => {
    const { result } = await monter();
    expect(request).toHaveBeenCalledWith("screen");
    expect(result.current).toBe("actif");
    await changerVisibilite("hidden");
    act(() => sentinelles[0].liberer());
    expect(result.current).toBe("attente");
    expect(request).toHaveBeenCalledOnce();
    await changerVisibilite("visible");
    expect(request).toHaveBeenCalledTimes(2);
    expect(result.current).toBe("actif");
  });

  it("ne redemande pas un verrou déjà tenu", async () => {
    await monter();
    await changerVisibilite("visible");
    expect(request).toHaveBeenCalledOnce();
  });

  it("dit quand le téléphone refuse, sans casser la surveillance", async () => {
    request.mockRejectedValueOnce(new DOMException("économie d'énergie", "NotAllowedError"));
    const { result } = await monter();
    expect(result.current).toBe("refuse");
  });

  it("dit quand le navigateur ne connaît pas le Wake Lock", async () => {
    vi.stubGlobal("navigator", {});
    const { result } = await monter();
    expect(result.current).toBe("indisponible");
  });

  it("rend le verrou à l'arrêt de la surveillance", async () => {
    const { result, rerender } = await monter();
    await act(async () => rerender({ a: false }));
    expect(sentinelles[0].release).toHaveBeenCalledOnce();
    expect(result.current).toBe("attente");
    act(() => sentinelles[0].liberer());
    expect(result.current).toBe("attente");
  });

  it("rend aussitôt un verrou obtenu après l'arrêt", async () => {
    const accord = Promise.withResolvers<FausseSentinelle>();
    request.mockImplementationOnce(() => accord.promise);
    const { unmount } = renderHook(() => useVerrouEcran(true));
    unmount();
    const tardive = new FausseSentinelle();
    await act(async () => accord.resolve(tardive));
    expect(tardive.release).toHaveBeenCalledOnce();
  });
});
