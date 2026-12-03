import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TitrePage } from "./titre-page";

describe("TitrePage", () => {
  it("affiche le titre seul", () => {
    const { container } = render(<TitrePage titre="Planifier un trajet" />);
    expect(screen.getByRole("heading", { level: 1, name: "Planifier un trajet" })).toBeInTheDocument();
    expect(container.querySelectorAll("p")).toHaveLength(0);
  });

  it("affiche le chapô et les actions", () => {
    render(<TitrePage titre="QG" sousTitre="Vigilance suivie par le QG" actions={<button type="button">Actualiser</button>} />);
    expect(screen.getByText("Vigilance suivie par le QG")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Actualiser" })).toBeInTheDocument();
  });
});
