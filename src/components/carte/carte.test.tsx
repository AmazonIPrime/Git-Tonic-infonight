import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Carte } from "./carte";

vi.mock("./carte-maplibre", () => ({ default: () => <p>Carte prête</p> }));

describe("Carte", () => {
  it("charge le moteur dans le navigateur seulement", async () => {
    render(<Carte />);
    expect(await screen.findByText("Carte prête")).toBeInTheDocument();
  });
});
