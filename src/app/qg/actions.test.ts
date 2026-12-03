// @vitest-environment node
import { refresh } from "next/cache";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listerSignesVie, listerTests } from "@/lib/data/qg";
import { fermerDb } from "@/lib/db/connexion";
import { envoyerTestVigilance, signalerBienEtre, signalerMouvement } from "./actions";

vi.mock("next/cache", () => ({ refresh: vi.fn() }));

describe("actions du QG", () => {
  beforeEach(() => {
    process.env.DB_PATH = ":memory:";
    vi.mocked(refresh).mockClear();
  });
  afterEach(() => {
    fermerDb();
    delete process.env.DB_PATH;
  });

  it("enregistre un check-in", async () => {
    await signalerBienEtre();
    expect(listerSignesVie()).toMatchObject([{ type: "checkin", intensite: null }]);
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("enregistre un test en recalculant le niveau", async () => {
    expect(await envoyerTestVigilance([300, 700, 650], 0)).toBe(true);
    expect(listerTests()).toMatchObject([{ tempsMedianMs: 650, fauxDeparts: 0, niveau: "degradee" }]);
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("refuse un test incohérent", async () => {
    expect(await envoyerTestVigilance("vite", 0)).toBe(false);
    expect(listerTests()).toEqual([]);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("enregistre un mouvement réel et refuse une valeur invalide", async () => {
    expect(await signalerMouvement(3.2)).toBe(true);
    expect(await signalerMouvement(Number.NaN)).toBe(false);
    expect(listerSignesVie()).toMatchObject([{ type: "mouvement", intensite: 3.2 }]);
  });
});
