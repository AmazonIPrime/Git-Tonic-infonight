import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { usePosition, useSuiviPosition } from "./position";

function installerGps(impl: (ok: PositionCallback, ko: PositionErrorCallback) => void) {
  Object.defineProperty(navigator, "geolocation", { configurable: true, value: { getCurrentPosition: vi.fn(impl) } });
}

const mesure = (lat: number, lon: number, accuracy = 12, timestamp = 1_000) => ({ coords: { latitude: lat, longitude: lon, accuracy }, timestamp }) as GeolocationPosition;

/** GPS suivi : garde les rappels pour envoyer des relevés à la demande du test. */
function installerSuivi() {
  const gps = { ok: null as PositionCallback | null, ko: null as PositionErrorCallback | null, options: null as PositionOptions | null | undefined };
  const watchPosition = vi.fn((ok: PositionCallback, ko: PositionErrorCallback, options?: PositionOptions) => {
    Object.assign(gps, { ok, ko, options });
    return 7;
  });
  const clearWatch = vi.fn();
  const premier = { ok: null as PositionCallback | null };
  const getCurrentPosition = vi.fn((ok: PositionCallback) => {
    premier.ok = ok;
  });
  Object.defineProperty(navigator, "geolocation", { configurable: true, value: { watchPosition, clearWatch, getCurrentPosition } });
  return { gps, watchPosition, clearWatch, premier };
}

describe("usePosition", () => {
  afterEach(() => {
    Reflect.deleteProperty(navigator, "geolocation");
  });

  it("renvoie la position, la précision et l'heure de mesure", () => {
    installerGps((ok) => ok({ coords: { latitude: -24.7, longitude: 15.3, accuracy: 12 }, timestamp: 1_000 } as GeolocationPosition));
    const { result } = renderHook(() => usePosition());
    act(() => result.current.localiser());
    expect(result.current.position).toEqual({ lat: -24.7, lon: 15.3 });
    expect(result.current.precisionM).toBe(12);
    expect(result.current.mesureeLe).toEqual(new Date(1_000));
    expect(result.current.enCours).toBe(false);
  });

  it("explique un refus de localisation", () => {
    installerGps((_ok, ko) => ko({ code: 1, message: "denied" } as GeolocationPositionError));
    const { result } = renderHook(() => usePosition());
    act(() => result.current.localiser());
    expect(result.current.position).toBeNull();
    expect(result.current.erreur).toMatch(/refusée/);
  });

  it("signale un navigateur sans GPS", () => {
    const { result } = renderHook(() => usePosition());
    act(() => result.current.localiser());
    expect(result.current.erreur).toMatch(/pas accès au GPS/);
  });

  it("explique que le GPS exige une connexion sécurisée", () => {
    installerGps(vi.fn());
    Object.defineProperty(window, "isSecureContext", { configurable: true, value: false });
    const { result } = renderHook(() => usePosition());
    act(() => result.current.localiser());
    expect(result.current.erreur).toMatch(/https/);
    Reflect.deleteProperty(window, "isSecureContext");
  });
});

describe("useSuiviPosition", () => {
  afterEach(() => {
    Reflect.deleteProperty(navigator, "geolocation");
  });

  it("suit la position en haute précision et s'arrête au démontage", () => {
    const { gps, watchPosition, clearWatch } = installerSuivi();
    const { result, unmount } = renderHook(() => useSuiviPosition());
    expect(result.current.enCours).toBe(true);
    expect(gps.options?.enableHighAccuracy).toBe(true);
    act(() => gps.ok?.(mesure(-24.7, 15.3)));
    act(() => gps.ok?.(mesure(-24.71, 15.31, 8, 2_000)));
    expect(result.current).toMatchObject({ position: { lat: -24.71, lon: 15.31 }, precisionM: 8, enCours: false, erreur: null });
    expect(watchPosition).toHaveBeenCalledTimes(1);
    unmount();
    expect(clearWatch).toHaveBeenCalledWith(7);
  });

  it("demande un premier relevé à part, sans écraser un relevé plus récent du suivi ni après démontage", () => {
    const { gps, premier } = installerSuivi();
    const { result, unmount } = renderHook(() => useSuiviPosition());
    act(() => premier.ok?.(mesure(-20.35, 118.6, 30, 1_000)));
    expect(result.current).toMatchObject({ position: { lat: -20.35, lon: 118.6 }, precisionM: 30, enCours: false });
    act(() => gps.ok?.(mesure(-20.36, 118.61, 8, 3_000)));
    act(() => premier.ok?.(mesure(-20.35, 118.6, 30, 2_000)));
    expect(result.current.position).toEqual({ lat: -20.36, lon: 118.61 });
    const rappel = premier.ok;
    unmount();
    expect(() => rappel?.(mesure(0, 0))).not.toThrow();
  });

  it("garde la dernière position réelle quand le signal se perd, puis relance", () => {
    const { gps, watchPosition, clearWatch } = installerSuivi();
    const { result } = renderHook(() => useSuiviPosition());
    act(() => gps.ok?.(mesure(-24.7, 15.3)));
    act(() => gps.ko?.({ code: 2, message: "perdu" } as GeolocationPositionError));
    expect(result.current.position).toEqual({ lat: -24.7, lon: 15.3 });
    expect(result.current.erreur).toMatch(/pas de signal/);
    act(() => result.current.relancer());
    expect(result.current.erreur).toBeNull();
    expect(clearWatch).toHaveBeenCalledTimes(1);
    expect(watchPosition).toHaveBeenCalledTimes(2);
    act(() => gps.ko?.({ code: 9, message: "inconnue" } as GeolocationPositionError));
    expect(result.current.erreur).toBe("inconnue");
  });

  it("ne demande rien tant qu'il est inactif", () => {
    const { watchPosition } = installerSuivi();
    const { result } = renderHook(() => useSuiviPosition(false));
    expect(watchPosition).not.toHaveBeenCalled();
    expect(result.current.enCours).toBe(false);
  });

  it("signale un navigateur sans GPS sans rien demander", () => {
    const { result } = renderHook(() => useSuiviPosition());
    expect(result.current.erreur).toMatch(/pas accès au GPS/);
    expect(result.current.enCours).toBe(false);
  });
});
