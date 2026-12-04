import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { capEvenement, useCap } from "./cap";

type Orientation = { alpha?: number | null; absolute?: boolean; webkitCompassHeading?: number; webkitCompassAccuracy?: number };

/** Événement d'orientation factice (jsdom n'a pas de capteur). */
function orientation(type: string, champs: Orientation): Event {
  return Object.assign(new Event(type), { alpha: null, absolute: false, ...champs });
}

function installerOrientation(requestPermission?: () => Promise<string>) {
  const constructeur = requestPermission ? { requestPermission: vi.fn(requestPermission) } : {};
  Object.defineProperty(window, "DeviceOrientationEvent", { configurable: true, value: constructeur });
  return constructeur as { requestPermission?: ReturnType<typeof vi.fn> };
}

function installerAbsolu() {
  installerOrientation();
  Object.defineProperty(window, "ondeviceorientationabsolute", { configurable: true, value: null });
}

function angleEcran(angle: number | null) {
  Object.defineProperty(window.screen, "orientation", { configurable: true, value: angle === null ? undefined : { angle } });
}

afterEach(() => {
  Reflect.deleteProperty(window, "DeviceOrientationEvent");
  Reflect.deleteProperty(window, "ondeviceorientationabsolute");
  Reflect.deleteProperty(window.screen, "orientation");
});

describe("capEvenement", () => {
  it("lit le cap de l'iPhone, corrigé de l'orientation de l'écran", () => {
    expect(capEvenement(orientation("deviceorientation", { webkitCompassHeading: 30 }) as DeviceOrientationEvent)).toBe(30);
    angleEcran(90);
    expect(capEvenement(orientation("deviceorientation", { webkitCompassHeading: 300 }) as DeviceOrientationEvent)).toBe(30);
  });

  it("ignore le cap d'un iPhone dont la boussole n'est pas étalonnée (précision négative)", () => {
    expect(capEvenement(orientation("deviceorientation", { webkitCompassHeading: 0, webkitCompassAccuracy: -1 }) as DeviceOrientationEvent)).toBeNull();
    expect(capEvenement(orientation("deviceorientation", { webkitCompassHeading: 12, webkitCompassAccuracy: 15 }) as DeviceOrientationEvent)).toBe(12);
  });

  it("convertit un alpha absolu en cap", () => {
    expect(capEvenement(orientation("deviceorientationabsolute", { alpha: 90 }) as DeviceOrientationEvent)).toBe(270);
    expect(capEvenement(orientation("deviceorientation", { alpha: 0, absolute: true }) as DeviceOrientationEvent)).toBe(0);
  });

  it("ignore un alpha relatif ou absent : ce n'est pas un cap", () => {
    expect(capEvenement(orientation("deviceorientation", { alpha: 90 }) as DeviceOrientationEvent)).toBeNull();
    expect(capEvenement(orientation("deviceorientationabsolute", { alpha: null }) as DeviceOrientationEvent)).toBeNull();
    expect(capEvenement(orientation("deviceorientationabsolute", { alpha: Number.NaN }) as DeviceOrientationEvent)).toBeNull();
  });
});

describe("useCap", () => {
  it("sans capteur, se replie sur le cap GPS quand l'explorateur marche", () => {
    const { result, rerender } = renderHook((p: { vitesseMs: number | null }) => useCap({ actif: true, capGps: 370, vitesseMs: p.vitesseMs }), {
      initialProps: { vitesseMs: 1.2 as number | null },
    });
    expect(result.current).toMatchObject({ cap: 10, source: "gps", permission: "indisponible" });
    rerender({ vitesseMs: 0.2 });
    expect(result.current).toMatchObject({ cap: null, source: null });
    rerender({ vitesseMs: null });
    expect(result.current.cap).toBeNull();
  });

  it("ne donne rien à l'arrêt de la navigation ni sans mesure", () => {
    expect(renderHook(() => useCap({ actif: false, capGps: 90, vitesseMs: 2 })).result.current.cap).toBeNull();
    expect(renderHook(() => useCap({ actif: true })).result.current.cap).toBeNull();
  });

  it("suit la boussole absolue (Android), lissée, et retire l'écouteur à la fin", () => {
    installerAbsolu();
    const retrait = vi.spyOn(window, "removeEventListener");
    const { result, unmount } = renderHook(() => useCap({ actif: true, capGps: 200, vitesseMs: 2 }));
    expect(result.current.permission).toBe("accordee");
    act(() => {
      window.dispatchEvent(orientation("deviceorientationabsolute", { alpha: 1 }));
      window.dispatchEvent(orientation("deviceorientationabsolute", { alpha: 355 }));
    });
    expect(result.current.source).toBe("boussole");
    // Caps 359° puis 5° : la moyenne circulaire passe par le nord (2°), pas par le sud.
    expect(result.current.cap).toBeCloseTo(2, 5);
    // Une mesure sans valeur ne change rien.
    act(() => window.dispatchEvent(orientation("deviceorientationabsolute", { alpha: null })));
    expect(result.current.cap).toBeCloseTo(2, 5);
    unmount();
    expect(retrait).toHaveBeenCalledWith("deviceorientationabsolute", expect.any(Function));
    retrait.mockRestore();
  });

  it("n'affiche pas l'ancien cap de boussole à la reprise de la navigation", () => {
    installerAbsolu();
    const { result, rerender } = renderHook((p: { actif: boolean }) => useCap({ actif: p.actif }), { initialProps: { actif: true } });
    act(() => window.dispatchEvent(orientation("deviceorientationabsolute", { alpha: 270 })));
    expect(result.current.cap).toBeCloseTo(90, 5);
    rerender({ actif: false });
    rerender({ actif: true });
    // Pas encore de mesure depuis la reprise : cap inconnu, pas celui d'avant.
    expect(result.current).toMatchObject({ cap: null, source: null });
  });

  it("ne redessine pas pour moins de 2°", () => {
    installerAbsolu();
    const { result } = renderHook(() => useCap({ actif: true }));
    act(() => window.dispatchEvent(orientation("deviceorientationabsolute", { alpha: 270 })));
    expect(result.current.cap).toBeCloseTo(90, 5);
    act(() => window.dispatchEvent(orientation("deviceorientationabsolute", { alpha: 268 })));
    // Moyenne de 90 et 92 = 91 : moins de 2° d'écart, cap inchangé.
    expect(result.current.cap).toBeCloseTo(90, 5);
    act(() => {
      for (let i = 0; i < 5; i++) window.dispatchEvent(orientation("deviceorientationabsolute", { alpha: 250 }));
    });
    expect(result.current.cap).toBeCloseTo(110, 5);
  });

  it("ignore des mesures qui s'annulent", () => {
    installerAbsolu();
    const { result } = renderHook(() => useCap({ actif: true }));
    act(() => {
      window.dispatchEvent(orientation("deviceorientationabsolute", { alpha: 0 }));
      window.dispatchEvent(orientation("deviceorientationabsolute", { alpha: 180 }));
    });
    // La première mesure seule (0) a été retenue ; la moyenne 0/180 est indéfinie et n'écrase rien.
    expect(result.current.cap).toBeCloseTo(0, 5);
  });

  it("sur iPhone, attend l'accord demandé par un geste puis lit webkitCompassHeading", async () => {
    const c = installerOrientation(async () => "granted");
    const { result } = renderHook(() => useCap({ actif: true }));
    expect(result.current.permission).toBe("a-demander");
    act(() => window.dispatchEvent(orientation("deviceorientation", { webkitCompassHeading: 45 })));
    expect(result.current.cap).toBeNull();
    await act(() => result.current.demander());
    expect(c.requestPermission).toHaveBeenCalledTimes(1);
    expect(result.current.permission).toBe("accordee");
    act(() => window.dispatchEvent(orientation("deviceorientation", { webkitCompassHeading: 45 })));
    expect(result.current).toMatchObject({ cap: 45, source: "boussole" });
  });

  it("note le refus de l'iPhone, même quand la demande échoue", async () => {
    installerOrientation(async () => "denied");
    const refus = renderHook(() => useCap({ actif: true }));
    await act(() => refus.result.current.demander());
    expect(refus.result.current.permission).toBe("refusee");
    refus.unmount();

    installerOrientation(() => Promise.reject(new Error("hors d'un geste")));
    const echec = renderHook(() => useCap({ actif: true }));
    await act(() => echec.result.current.demander());
    expect(echec.result.current.permission).toBe("refusee");
  });

  it("ne demande rien quand la permission n'existe pas", async () => {
    const { result } = renderHook(() => useCap({ actif: true }));
    await act(() => result.current.demander());
    expect(result.current.permission).toBe("indisponible");
  });
});
