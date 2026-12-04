import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DUREE_NOTIFICATION_MS } from "./file";
import { useFileNotifications } from "./use-file-notifications";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const avancer = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
const info = (cle: string) => ({ cle, niveau: "info" as const, titre: cle });

describe("useFileNotifications", () => {
  it("disparaît seule au bout d'environ 6 s puis montre la suivante, qui a droit à sa durée entière", () => {
    const { result } = renderHook(() => useFileNotifications());
    act(() => result.current.ajouter([info("a"), info("b")]));
    expect(result.current.courante?.cle).toBe("a");
    expect(result.current.enAttente).toBe(1);
    expect(DUREE_NOTIFICATION_MS).toBe(6000);
    avancer(DUREE_NOTIFICATION_MS - 1);
    expect(result.current.courante?.cle).toBe("a");
    avancer(1);
    expect(result.current.courante?.cle).toBe("b");
    avancer(DUREE_NOTIFICATION_MS - 1);
    expect(result.current.courante?.cle).toBe("b");
    avancer(1);
    expect(result.current.courante).toBeNull();
  });

  it("fermer (balayage) retire la notification tout de suite et ne laisse aucune minuterie en retard", () => {
    const { result } = renderHook(() => useFileNotifications());
    act(() => result.current.ajouter([info("a"), info("b")]));
    act(() => result.current.fermer(result.current.courante?.id ?? -1));
    expect(result.current.courante?.cle).toBe("b");
    // La minuterie de « a » ne ferme pas « b » avant son temps.
    avancer(DUREE_NOTIFICATION_MS - 1);
    expect(result.current.courante?.cle).toBe("b");
  });

  it("une notification remplacée repart pour sa durée entière", () => {
    const { result } = renderHook(() => useFileNotifications());
    act(() => result.current.ajouter([info("a")]));
    avancer(5000);
    act(() => result.current.ajouter([{ ...info("a"), titre: "mise à jour" }]));
    avancer(5000);
    expect(result.current.courante?.titre).toBe("mise à jour");
    avancer(1000);
    expect(result.current.courante).toBeNull();
  });

  it("ne fait rien sans événement", () => {
    const { result } = renderHook(() => useFileNotifications(1000));
    act(() => result.current.ajouter([]));
    expect(result.current.courante).toBeNull();
  });
});
