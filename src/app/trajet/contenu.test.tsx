import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { listerLieux, listerTrajets } from "@/lib/data/trajet";
import { ContenuTrajet } from "./contenu";

vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("@/lib/data/trajet", () => ({ listerLieux: vi.fn(), listerTrajets: vi.fn() }));
vi.mock("./actions", () => ({ supprimerUnLieu: vi.fn(), supprimerUnTrajet: vi.fn() }));
vi.mock("./planificateur", () => ({ Planificateur: () => null }));

async function afficher(params: Record<string, string>) {
  render(await ContenuTrajet({ searchParams: Promise.resolve(params) }));
}

describe("contenu de la page trajet", () => {
  beforeEach(() => {
    vi.mocked(listerLieux).mockReturnValue([]);
    vi.mocked(listerTrajets).mockReturnValue([]);
  });

  it("invite à tracer et affiche l'erreur de saisie", async () => {
    await afficher({ erreur: "trajet" });
    expect(screen.getByRole("alert")).toHaveTextContent(/au moins deux points/);
    expect(screen.getByText("Aucun trajet pour l'instant.")).toBeInTheDocument();
    expect(screen.getByText(/pose ton camp/)).toBeInTheDocument();
  });

  it("résume chaque trajet et liste les lieux", async () => {
    vi.mocked(listerTrajets).mockReturnValue([
      { id: 1, nom: "Dune 45", creeLe: "2026-12-03T20:00:00.000Z", points: [{ lat: 0, lon: 0, altitude: 100 }, { lat: 0.01, lon: 0, altitude: null }], etapes: [] },
    ]);
    vi.mocked(listerLieux).mockReturnValue([{ id: 2, nom: "Camp", type: "camp", lat: 0, lon: 0 }]);
    await afficher({});
    expect(screen.getByText("Dune 45")).toBeInTheDocument();
    expect(screen.getByText(/1,1 km/)).toBeInTheDocument();
    expect(screen.getByText(/Altitudes en partie indisponibles/)).toBeInTheDocument();
    expect(screen.getByText("Camp (camp)")).toBeInTheDocument();
    const supprimer = screen.getAllByRole("button", { name: "Supprimer" });
    expect(supprimer).toHaveLength(2);
    for (const b of supprimer) expect(b).toHaveAttribute("type", "submit");
  });
});
