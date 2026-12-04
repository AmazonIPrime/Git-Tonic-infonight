import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useVeille } from "./veille";

/** Verrou d'écran factice : relâché à la demande, comme le fait le navigateur quand l'appli passe en arrière-plan. */
function verrouFactice() {
  const ecouteurs: (() => void)[] = [];
  const verrou = {
    released: false,
    release: vi.fn(async () => {
      verrou.released = true;
      ecouteurs.forEach((f) => f());
    }),
    addEventListener: vi.fn((_type: string, f: () => void) => ecouteurs.push(f)),
  };
  return verrou;
}

function installerWakeLock(request: () => Promise<unknown>) {
  const wakeLock = { request: vi.fn(request) };
  Object.defineProperty(navigator, "wakeLock", { configurable: true, value: wakeLock });
  return wakeLock;
}

function visibilite(etat: "visible" | "hidden") {
  Object.defineProperty(document, "visibilityState", { configurable: true, value: etat });
  document.dispatchEvent(new Event("visibilitychange"));
}

afterEach(() => {
  Reflect.deleteProperty(navigator, "wakeLock");
  Reflect.deleteProperty(document, "visibilityState");
});

describe("useVeille", () => {
  it("garde l'écran allumé puis le relâche à l'arrêt", async () => {
    const verrou = verrouFactice();
    const wakeLock = installerWakeLock(async () => verrou);
    const { result, rerender } = renderHook((p: { actif: boolean }) => useVeille(p.actif), { initialProps: { actif: true } });
    await waitFor(() => expect(result.current.active).toBe(true));
    expect(wakeLock.request).toHaveBeenCalledWith("screen");
    rerender({ actif: false });
    expect(verrou.release).toHaveBeenCalled();
    expect(result.current.active).toBe(false);
  });

  it("reprend le verrou au retour de l'appli au premier plan", async () => {
    const verrous = [verrouFactice(), verrouFactice()];
    let n = 0;
    const wakeLock = installerWakeLock(async () => verrous[n++]);
    const { result } = renderHook(() => useVeille(true));
    await waitFor(() => expect(result.current.active).toBe(true));
    // Le navigateur relâche le verrou quand la page est cachée.
    await act(async () => {
      visibilite("hidden");
      await verrous[0].release();
    });
    expect(result.current.active).toBe(false);
    expect(wakeLock.request).toHaveBeenCalledTimes(1);
    await act(async () => visibilite("visible"));
    await waitFor(() => expect(result.current.active).toBe(true));
    expect(wakeLock.request).toHaveBeenCalledTimes(2);
  });

  it("ne redemande pas un verrou déjà tenu", async () => {
    const wakeLock = installerWakeLock(async () => verrouFactice());
    const { result } = renderHook(() => useVeille(true));
    await waitFor(() => expect(result.current.active).toBe(true));
    await act(async () => visibilite("visible"));
    expect(wakeLock.request).toHaveBeenCalledTimes(1);
  });

  it("ne prend pas deux verrous quand l'appli revient au premier plan pendant la demande", async () => {
    const verrous = [verrouFactice(), verrouFactice()];
    const accords: (() => void)[] = [];
    let n = 0;
    const wakeLock = installerWakeLock(() => {
      const verrou = verrous[n++];
      return new Promise((r) => accords.push(() => r(verrou)));
    });
    const { result, unmount } = renderHook(() => useVeille(true));
    // Demande en cours ; l'appli passe en arrière-plan et revient avant la réponse du navigateur.
    await act(async () => {
      visibilite("hidden");
      visibilite("visible");
    });
    await act(async () => accords.forEach((accorder) => accorder()));
    expect(result.current.active).toBe(true);
    expect(wakeLock.request).toHaveBeenCalledTimes(1);
    unmount();
    // Aucun verrou orphelin : l'écran pourra s'éteindre une fois la navigation quittée.
    expect(verrous.slice(0, n).every((v) => v.released)).toBe(true);
  });

  it("redemande le verrou si la demande en cours a échoué pendant un passage en arrière-plan", async () => {
    const verrou = verrouFactice();
    let refuser: (e: Error) => void = () => {};
    let n = 0;
    const wakeLock = installerWakeLock(() => (n++ === 0 ? new Promise((_r, rejeter) => (refuser = rejeter)) : Promise.resolve(verrou)));
    const { result } = renderHook(() => useVeille(true));
    await act(async () => {
      visibilite("hidden");
      visibilite("visible");
    });
    await act(async () => refuser(new Error("page cachée")));
    await waitFor(() => expect(result.current.active).toBe(true));
    expect(wakeLock.request).toHaveBeenCalledTimes(2);
  });

  it("relâche un verrou obtenu après l'arrêt", async () => {
    const verrou = verrouFactice();
    let accorder: (v: unknown) => void = () => {};
    installerWakeLock(() => new Promise((r) => (accorder = r)));
    const { unmount } = renderHook(() => useVeille(true));
    unmount();
    await act(async () => accorder(verrou));
    expect(verrou.release).toHaveBeenCalled();
  });

  it("ignore un refus du navigateur", async () => {
    const wakeLock = installerWakeLock(() => Promise.reject(new Error("économie d'énergie")));
    const { result } = renderHook(() => useVeille(true));
    await waitFor(() => expect(wakeLock.request).toHaveBeenCalled());
    expect(result.current.active).toBe(false);
  });

  it("ne fait rien sans l'API ou à l'arrêt", () => {
    expect(renderHook(() => useVeille(true)).result.current.active).toBe(false);
    const wakeLock = installerWakeLock(async () => verrouFactice());
    expect(renderHook(() => useVeille(false)).result.current.active).toBe(false);
    expect(wakeLock.request).not.toHaveBeenCalled();
  });
});
