import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Barre } from "./barre";

let chemin = "/";
vi.mock("next/navigation", () => ({ usePathname: () => chemin }));

describe("Barre", () => {
  it("affiche « Namib » à l'accueil, avec le menu, sans retour ni nom d'explorateur", () => {
    chemin = "/";
    const { container } = render(<Barre />);
    expect(screen.getByText("Namib")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /retour/i })).toBeNull();
    expect(screen.getByRole("button", { name: /menu/i })).toBeInTheDocument();
    expect(container).not.toHaveTextContent(/explorateur/i);
    // L'accueil est une page qui défile : la barre est dans le flux.
    expect(container.querySelector("header")).toHaveClass("sticky");
  });

  it.each(["/carte", "/sante", "/qg"])("n'a aucun titre de marque ni fil d'Ariane sur %s : le retour à l'accueil et le menu", (page) => {
    chemin = page;
    const { container } = render(<Barre />);
    expect(screen.queryByText("Namib")).toBeNull();
    expect(container).not.toHaveTextContent(/explorateur/i);
    expect(container.querySelector("header > div > p")).toBeNull();
    expect(screen.getByRole("link", { name: "Retour à l'accueil" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("button", { name: /menu/i })).toBeInTheDocument();
    expect(container.querySelector("header")).toHaveClass("sticky");
  });

  it("pose le script du thème sur toutes les pages", () => {
    chemin = "/qg";
    const { container } = render(<Barre />);
    expect(container.querySelector("script")?.innerHTML).toContain("sombre");
  });
});
