import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CLE_OPERATEUR, ecrireOperateur, lireOperateur, nettoyerOperateur, useOperateur } from "./operateur";

describe("nom de l'opérateur du QG", () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it("est vide au départ, puis mémorisé sur l'écran et suivi par les composants", () => {
    const { result } = renderHook(() => useOperateur());
    expect(result.current).toBe("");
    act(() => ecrireOperateur("  Marie  "));
    expect(result.current).toBe("Marie");
    expect(localStorage.getItem(CLE_OPERATEUR)).toBe("Marie");
    act(() => ecrireOperateur(" "));
    expect(result.current).toBe("");
    expect(localStorage.getItem(CLE_OPERATEUR)).toBeNull();
  });

  it("borne la longueur comme le serveur", () => {
    expect(nettoyerOperateur("x".repeat(60))).toHaveLength(40);
  });

  it("garde le nom pour la page quand le stockage est refusé", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("refusé");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("refusé");
    });
    ecrireOperateur("Hakim");
    expect(lireOperateur()).toBe("Hakim");
  });
});
