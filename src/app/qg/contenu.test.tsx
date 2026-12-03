import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listerSignesVie, listerTests } from "@/lib/data/qg";
import { ContenuQg } from "./contenu";

vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("@/lib/data/qg", () => ({ listerTests: vi.fn(), listerSignesVie: vi.fn() }));
vi.mock("./activite", () => ({ Activite: () => null }));
vi.mock("./bouton-bien-etre", () => ({ BoutonBienEtre: () => <button>Je vais bien</button> }));
vi.mock("./rafraichisseur", () => ({ Rafraichisseur: () => <p>rafraîchissement automatique</p> }));
vi.mock("./test-vigilance", () => ({ TestVigilance: () => null }));

async function afficher() {
  render(await ContenuQg());
}

describe("contenu de la page QG", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-03T22:00:00Z"));
    vi.mocked(listerTests).mockReturnValue([]);
    vi.mocked(listerSignesVie).mockReturnValue([]);
  });
  afterEach(() => vi.useRealTimers());

  it("part vide avec un message d'invite", async () => {
    await afficher();
    expect(screen.getByRole("button", { name: "Je vais bien" })).toBeInTheDocument();
    expect(screen.getByText("rafraîchissement automatique")).toBeInTheDocument();
    expect(screen.getByText("À SURVEILLER")).toBeInTheDocument();
    expect(screen.getByText("Aucun signe de vie enregistré pour l'instant.")).toBeInTheDocument();
    expect(screen.getByText(/Aucun test passé/)).toBeInTheDocument();
    expect(screen.getByText(/Aucun check-in ni mouvement/)).toBeInTheDocument();
  });

  it("montre le dernier signe de vie et l'historique", async () => {
    vi.mocked(listerTests).mockReturnValue([{ id: 1, date: "2026-12-03T21:30:00.000Z", tempsMedianMs: 320, fauxDeparts: 0, niveau: "bonne" }]);
    vi.mocked(listerSignesVie).mockReturnValue([
      { id: 2, date: "2026-12-03T21:55:00.000Z", type: "mouvement", intensite: 2.4 },
      { id: 1, date: "2026-12-03T21:50:00.000Z", type: "checkin", intensite: null },
    ]);
    await afficher();
    expect(screen.getByText("OK")).toBeInTheDocument();
    expect(screen.getByText(/Dernier signe de vie : mouvement détecté le 03\/12 à 21:55 UTC, il y a 5 min/)).toBeInTheDocument();
    expect(screen.getByText("03/12 à 21:30 UTC : 320 ms, 0 faux départ(s), vigilance bonne")).toBeInTheDocument();
    expect(screen.getByText("03/12 à 21:55 UTC : mouvement détecté (2.4 m/s²)")).toBeInTheDocument();
    expect(screen.getByText("03/12 à 21:50 UTC : « Je vais bien »")).toBeInTheDocument();
  });

  it("passe en alerte après une longue inactivité", async () => {
    vi.mocked(listerTests).mockReturnValue([{ id: 1, date: "2026-12-03T20:00:00.000Z", tempsMedianMs: 700, fauxDeparts: 2, niveau: "degradee" }]);
    await afficher();
    expect(screen.getByText("ALERTE")).toBeInTheDocument();
    expect(screen.getByText("Aucun signe de vie depuis 120 min.")).toBeInTheDocument();
    expect(screen.getByText("Dernier test : vigilance dégradée.")).toBeInTheDocument();
  });
});
