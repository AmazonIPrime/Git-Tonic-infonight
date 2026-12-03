import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import PageAccueil from "./page";

// La lecture de la base est testée dans src/components/accueil/contenu.test.tsx.
vi.mock("@/components/accueil/contenu", () => ({ ContenuAccueil: () => <p>historique</p> }));

describe("page d'accueil", () => {
  it("rend le haut de page (titre, « Où aller ? ») puis l'historique", () => {
    render(<PageAccueil />);
    expect(screen.getByRole("heading", { level: 1, name: "Mes trajets" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Où aller ?" })).toHaveAttribute("href", "/carte?chercher=1");
    expect(screen.getByText("historique")).toBeInTheDocument();
  });
});
