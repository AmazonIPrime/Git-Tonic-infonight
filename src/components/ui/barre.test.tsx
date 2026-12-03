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
  });

  it("rappelle la page courante", () => {
    chemin = "/sante";
    const { container } = render(<Barre />);
    expect(container.querySelector("header > div > p")).toHaveTextContent("Environnement et santé");
  });
});
