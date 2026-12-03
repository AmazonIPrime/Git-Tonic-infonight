import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ContenuAccueil } from "./accueil";
import { CarteAccueil } from "./carte-accueil";

vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("@/lib/data/trajet", () => ({
  listerLieux: () => [{ id: 2, nom: "Camp", type: "camp", lat: -24.7, lon: 15.3 }],
  listerTrajets: () => [{ id: 1, nom: "Dune 45", creeLe: "2026-12-03T20:00:00.000Z", points: [{ lat: 0, lon: 0, altitude: 100 }] }],
}));
vi.mock("./carte-accueil", () => ({ CarteAccueil: vi.fn(() => null) }));

describe("contenu de l'accueil", () => {
  it("passe à la carte les lieux et les tracés enregistrés en base", async () => {
    render(await ContenuAccueil());
    expect(vi.mocked(CarteAccueil).mock.calls[0][0]).toEqual({
      lieux: [{ id: 2, nom: "Camp", type: "camp", lat: -24.7, lon: 15.3 }],
      traces: [{ id: 1, points: [{ lat: 0, lon: 0, altitude: 100 }] }],
    });
  });
});
