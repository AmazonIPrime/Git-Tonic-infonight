import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { listerProtocoles, lireProtocole, type ProtocoleResume } from "@/lib/data/protocoles";
import { ContenuProtocoles } from "./contenu";

vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("@/lib/data/protocoles", () => ({
  listerProtocoles: vi.fn(() => []),
  listerExecutions: vi.fn(() => []),
  lireProtocole: vi.fn(() => null),
}));
vi.mock("./actions", () => ({ creer: vi.fn(), modifier: vi.fn(), executer: vi.fn(), archiver: vi.fn(), supprimer: vi.fn() }));

async function afficher(params: Record<string, string>) {
  render(await ContenuProtocoles({ searchParams: Promise.resolve(params) }));
}

describe("contenu de la page protocoles", () => {
  it("démarre vide avec une invite et le formulaire, sans message", async () => {
    await afficher({ erreur: "trop_etapes" });
    expect(screen.getByText(/Aucun protocole en service pour l'instant/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Créer le protocole" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("sort les archivés de la liste et du bandeau des retards", async () => {
    const jamaisFait: ProtocoleResume = {
      id: 1,
      nom: "Robot",
      categorie: "robots",
      periodiciteJours: 1,
      creeLe: "2026-11-01T08:00:00Z",
      archive: true,
      nombreEtapes: 1,
      derniereExecution: null,
      dernierConforme: null,
    };
    vi.mocked(listerProtocoles).mockReturnValueOnce([jamaisFait, { ...jamaisFait, id: 2, nom: "Radio", archive: false }]);
    await afficher({});
    expect(screen.getByRole("alert")).toHaveTextContent("1 protocole en retard ou à refaire");
    expect(screen.getByRole("link", { name: "Exécuter Radio" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Exécuter Robot" })).not.toBeInTheDocument();
    expect(screen.getByText("Archivés (1)")).toBeInTheDocument();
  });

  it("signale un protocole introuvable", async () => {
    await afficher({ protocole: "9" });
    expect(screen.getByRole("alert")).toHaveTextContent("n'existe plus");
    expect(screen.getByRole("button", { name: "Créer le protocole" })).toBeInTheDocument();
  });

  it("ouvre le protocole choisi pour l'exécuter", async () => {
    vi.mocked(lireProtocole).mockReturnValue({ id: 3, nom: "Bilan", categorie: "santé", periodiciteJours: null, archive: false, etapes: [] });
    await afficher({ protocole: "3", erreur: "execution" });
    expect(lireProtocole).toHaveBeenCalledWith(3);
    expect(screen.getByRole("heading", { name: "Bilan" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("pour chaque étape");
  });
});
