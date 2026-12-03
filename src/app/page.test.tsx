import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import PageAccueil from "./page";

vi.mock("./accueil", () => ({ ContenuAccueil: () => <p>carte</p> }));

describe("page d'accueil", () => {
  it("garde un titre pour les lecteurs d'écran et rend la carte", () => {
    render(<PageAccueil />);
    expect(screen.getByRole("heading", { level: 1, name: "Assistance numérique de l’explorateur" })).toHaveClass("sr-only");
    expect(screen.getByText("carte")).toBeInTheDocument();
  });
});
