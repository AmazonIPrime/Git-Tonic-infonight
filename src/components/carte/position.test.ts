import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { usePosition } from "./position";

function installerGps(impl: (ok: PositionCallback, ko: PositionErrorCallback) => void) {
  Object.defineProperty(navigator, "geolocation", { configurable: true, value: { getCurrentPosition: vi.fn(impl) } });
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
});
