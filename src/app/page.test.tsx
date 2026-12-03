import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import PageAccueil from "./page";

describe("page d'accueil", () => {
  it("présente le projet, ses trois axes et un lien vers chaque chantier", () => {
    render(<PageAccueil />);
    expect(screen.getByRole("heading", { level: 1, name: "Assistance numérique de l'explorateur" })).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(3);
    for (const href of ["/cockpit", "/sante", "/protocoles", "/sortie", "/trajet", "/qg"]) {
      expect(screen.getAllByRole("link").some((l) => l.getAttribute("href") === href)).toBe(true);
    }
  });
});
