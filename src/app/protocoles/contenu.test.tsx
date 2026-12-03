import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { lireProtocole } from "@/lib/data/protocoles";
import { ContenuProtocoles } from "./contenu";

vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("@/lib/data/protocoles", () => ({
  listerProtocoles: vi.fn(() => []),
  listerExecutions: vi.fn(() => []),
  lireProtocole: vi.fn(() => null),
}));
vi.mock("./actions", () => ({ creer: vi.fn(), modifier: vi.fn(), executer: vi.fn(), supprimer: vi.fn() }));

async function afficher(params: Record<string, string>) {
  render(await ContenuProtocoles({ searchParams: Promise.resolve(params) }));
}

describe("contenu de la page protocoles", () => {
  it("démarre vide avec une invite et le formulaire, sans message", async () => {
    await afficher({ erreur: "trop_etapes" });
    expect(screen.getByText(/Aucun protocole pour l'instant/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Créer le protocole" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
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
