import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import PageAccueil from "./page";

describe("page d'accueil", () => {
  it("présente le projet et ses trois axes", () => {
    render(<PageAccueil />);
    expect(screen.getByRole("heading", { level: 1, name: "Assistance numérique de l'explorateur" })).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(3);
    expect(screen.getByRole("link", { name: "Préparer une sortie" })).toHaveAttribute("href", "/sortie");
  });
});
