import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { EnteteAccueil, SqueletteAccueil } from "./entete";

describe("haut de l'accueil", () => {
  it("donne le titre, « Où aller ? » vers la recherche et l'accès direct à la carte", () => {
    render(<EnteteAccueil />);
    expect(screen.getByRole("heading", { level: 1, name: "Mes trajets" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Où aller ?" })).toHaveAttribute("href", "/carte?chercher=1");
    expect(screen.getByRole("link", { name: "Ouvrir la carte" })).toHaveAttribute("href", "/carte");
  });

  it("squelette : statique, annoncé aux lecteurs d'écran", () => {
    const { container } = render(<SqueletteAccueil />);
    expect(screen.getByText("Lecture des trajets…")).toHaveClass("sr-only");
    expect(container.firstElementChild).toHaveAttribute("aria-busy", "true");
    expect(container.querySelector(".animate-pulse")).toBeNull();
  });
});
