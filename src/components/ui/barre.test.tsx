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
    expect(screen.getByRole("button", { name: /menu/i })).toBeInTheDocument();
    expect(container.querySelector("header > div > p")).toBeNull();
    // L'accueil est une page qui défile : la barre est dans le flux.
    expect(container.querySelector("header")).toHaveClass("sticky");
  });

  it("reste sur la carte plein écran : nom de l'appli, menu et script du thème", () => {
    chemin = "/carte";
    const { container } = render(<Barre />);
    expect(container.querySelector("header")).toHaveClass("sticky");
    expect(screen.getByRole("link", { name: "Explorateur, accueil" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("button", { name: /menu/i })).toBeInTheDocument();
    expect(container.querySelector("header > div > p")).toHaveTextContent("Carte");
    expect(container.querySelector("script")?.innerHTML).toContain("sombre");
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
