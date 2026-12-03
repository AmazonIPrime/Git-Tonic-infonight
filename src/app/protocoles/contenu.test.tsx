import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ContenuProtocoles } from "./contenu";

vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("@/lib/data/protocoles", () => ({ listerProtocoles: vi.fn(() => []) }));
vi.mock("./actions", () => ({ creer: vi.fn() }));

async function afficher(params: Record<string, string>) {
  render(await ContenuProtocoles({ searchParams: Promise.resolve(params) }));
}

describe("contenu de la page protocoles", () => {
  it("démarre vide avec une invite et le formulaire", async () => {
    await afficher({ erreur: "saisie" });
    expect(screen.getByText(/Aucun protocole pour l'instant/)).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Saisie incomplète");
  });
});
