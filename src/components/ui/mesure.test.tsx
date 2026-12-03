import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Mesure } from "./mesure";

describe("Mesure", () => {
  it("affiche la valeur, l'unité et le niveau", () => {
    render(<Mesure libelle="Température" valeur="41" unite="°C" niveau="danger" />);
    expect(screen.getByText("Température")).toBeInTheDocument();
    expect(screen.getByText("41")).toBeInTheDocument();
    expect(screen.getByText("°C")).toBeInTheDocument();
    expect(screen.getByText("Danger")).toBeInTheDocument();
  });

  it("dit « Indisponible » sans valeur réelle, sans inventer", () => {
    render(<Mesure libelle="Vent" valeur={null} unite="km/h" />);
    expect(screen.getByText("Indisponible")).toBeInTheDocument();
    expect(screen.queryByText("km/h")).toBeNull();
  });

  it("se passe d'unité", () => {
    const { container } = render(<Mesure libelle="UV" valeur="9" />);
    expect(container.querySelectorAll(".text-lg")).toHaveLength(0);
  });
});
