import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { listerLieux, listerTrajets, type Trajet } from "@/lib/data/trajet";
import { ContenuAccueil } from "./contenu";

vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("@/lib/data/trajet", () => ({ listerLieux: vi.fn(), listerTrajets: vi.fn() }));
vi.mock("@/app/trajet/actions", () => ({ supprimerUnTrajet: vi.fn() }));

const trajet = (id: number, nom: string, creeLe: string, altitude: number | null): Trajet => ({
  id,
  nom,
  creeLe,
  points: [
    { lat: -24.7, lon: 15.3, altitude },
    { lat: -24.71, lon: 15.3, altitude: altitude === null ? null : altitude + 40 },
  ],
  etapes: [],
});

async function afficher() {
  render(await ContenuAccueil());
}

describe("contenu de l'accueil", () => {
  beforeEach(() => {
    vi.mocked(listerTrajets).mockReturnValue([]);
    vi.mocked(listerLieux).mockReturnValue([]);
  });

  it("base vide : invite à préparer un trajet, sans statistiques", async () => {
    await afficher();
    expect(screen.getByText("Aucun trajet pour l’instant")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Préparer un trajet" })).toHaveAttribute("href", "/carte?chercher=1");
    expect(screen.queryByText("Distance totale")).toBeNull();
  });

  it("lieux seuls : statistiques réelles, historique vide", async () => {
    vi.mocked(listerLieux).mockReturnValue([{ id: 1, nom: "Camp", type: "camp", lat: -24, lon: 15 }]);
    await afficher();
    expect(screen.getByText("Lieu enregistré").nextElementSibling).toHaveTextContent("1");
    expect(screen.getByText("Trajet").nextElementSibling).toHaveTextContent("0");
    expect(screen.getByText("Aucun trajet pour l’instant")).toBeInTheDocument();
  });

  it("liste les trajets du plus récent au plus ancien, avec les totaux", async () => {
    vi.mocked(listerTrajets).mockReturnValue([
      trajet(1, "Ancien", "2026-11-01T08:00:00.000Z", 500),
      trajet(3, "Récent", "2026-12-03T08:00:00.000Z", null),
      trajet(2, "Milieu", "2026-11-20T08:00:00.000Z", 700),
    ]);
    vi.mocked(listerLieux).mockReturnValue([
      { id: 1, nom: "Camp", type: "camp", lat: -24, lon: 15 },
      { id: 2, nom: "Hélisurface", type: "helisurface", lat: -24.1, lon: 15 },
    ]);
    await afficher();
    const historique = screen.getByRole("region", { name: "Historique" });
    const titres = within(historique).getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(titres).toEqual(["Récent", "Milieu", "Ancien"]);
    expect(within(historique).getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual([
      "/carte?trajet=3",
      "/carte?trajet=2",
      "/carte?trajet=1",
    ]);
    expect(screen.getByText("Trajets").nextElementSibling).toHaveTextContent("3");
    expect(screen.getByText("Distance totale").nextElementSibling).toHaveTextContent("3,3 km");
    expect(screen.getByText("Dénivelé +").nextElementSibling).toHaveTextContent("+80 m");
    expect(screen.getByText("Lieux enregistrés").nextElementSibling).toHaveTextContent("2");
  });
});
