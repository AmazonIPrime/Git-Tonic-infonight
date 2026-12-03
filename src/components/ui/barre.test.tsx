import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Barre } from "./barre";

let chemin = "/";
vi.mock("next/navigation", () => ({ usePathname: () => chemin }));

describe("Barre", () => {
  it("ramène à l'accueil et offre le menu, sans fil d'Ariane à la racine", () => {
    chemin = "/";
    const { container } = render(<Barre />);
    expect(screen.getByRole("link", { name: "Explorateur, accueil" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("button", { name: "Menu" })).toBeInTheDocument();
    expect(container.querySelector("header > div > p")).toBeNull();
    // Sur la carte d'accueil, la barre flotte au-dessus de la carte.
    expect(container.querySelector("header")).toHaveClass("fixed");
  });

  it("pose le script du thème sur toutes les pages", () => {
    chemin = "/qg";
    const { container } = render(<Barre />);
    expect(container.querySelector("script")?.innerHTML).toContain("sombre");
  });

  it("rappelle la page courante", () => {
    chemin = "/sante";
    const { container } = render(<Barre />);
    expect(container.querySelector("header > div > p")).toHaveTextContent("Environnement et santé");
    expect(container.querySelector("header")).toHaveClass("sticky");
  });
});
