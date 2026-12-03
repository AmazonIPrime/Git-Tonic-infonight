import { afterEach, describe, expect, it, vi } from "vitest";
import {
  digestErreur,
  estEnLigne,
  LIBELLE_ATTENTE_RESEAU,
  LIBELLE_REESSAYER,
  libelleRelance,
  MESSAGE_HORS_LIGNE,
  MESSAGE_PAR_DEFAUT,
  messageErreur,
  surveillerReseau,
} from "./message-erreur";

describe("message d'erreur", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("choisit le message selon le réseau", () => {
    expect(messageErreur(true)).toBe(MESSAGE_PAR_DEFAUT);
    expect(messageErreur(false)).toBe(MESSAGE_HORS_LIGNE);
  });

  it("annonce une relance différée tant qu'il n'y a pas de réseau", () => {
    expect(libelleRelance(true)).toBe(LIBELLE_REESSAYER);
    expect(libelleRelance(false)).toBe(LIBELLE_ATTENTE_RESEAU);
  });

  it("ne lit le digest que sur une erreur qui en porte un", () => {
    expect(digestErreur(Object.assign(new Error("x"), { digest: "abc123" }))).toBe("abc123");
    expect(digestErreur(Object.assign(new Error("x"), { digest: "" }))).toBeUndefined();
    expect(digestErreur(Object.assign(new Error("x"), { digest: 42 }))).toBeUndefined();
    expect(digestErreur(new Error("x"))).toBeUndefined();
    expect(digestErreur({ digest: "abc123" })).toBeUndefined();
  });

  it("ne se dit hors ligne que si le navigateur l'affirme", () => {
    vi.stubGlobal("navigator", { onLine: false });
    expect(estEnLigne()).toBe(false);
    vi.stubGlobal("navigator", { onLine: true });
    expect(estEnLigne()).toBe(true);
    vi.stubGlobal("navigator", {});
    expect(estEnLigne()).toBe(true);
    vi.stubGlobal("navigator", undefined);
    expect(estEnLigne()).toBe(true);
  });

  it("prévient des changements de réseau jusqu'au désabonnement", () => {
    const prevenir = vi.fn();
    const arreter = surveillerReseau(prevenir);
    globalThis.dispatchEvent(new Event("offline"));
    globalThis.dispatchEvent(new Event("online"));
    expect(prevenir).toHaveBeenCalledTimes(2);
    arreter();
    globalThis.dispatchEvent(new Event("offline"));
    expect(prevenir).toHaveBeenCalledTimes(2);
  });
});
