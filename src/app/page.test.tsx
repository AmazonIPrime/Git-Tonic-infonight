import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import PageAccueil from "./page";

describe("page d'accueil", () => {
  it("présente le projet, ses trois axes et un lien vers chaque chantier", () => {
    render(<PageAccueil />);
    expect(screen.getByRole("heading", { level: 1, name: "Assistance numérique de l’explorateur" })).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(3);
    for (const href of ["/cockpit", "/sante", "/protocoles", "/sortie", "/trajet", "/qg"]) {
      expect(screen.getAllByRole("link").some((l) => l.getAttribute("href") === href)).toBe(true);
    }
  });

  it("propose le cockpit en action principale et le trajet en second", () => {
    render(<PageAccueil />);
    expect(screen.getByText("Désert du Namib · mission en solitaire")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ouvrir le cockpit" })).toHaveAttribute("href", "/cockpit");
    expect(screen.getAllByRole("link", { name: /Planifier un trajet/ }).some((l) => l.getAttribute("href") === "/trajet")).toBe(true);
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(3);
  });
});
