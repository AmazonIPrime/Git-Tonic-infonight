import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import PageTrajet from "./page";

vi.mock("./contenu", () => ({ ContenuTrajet: () => null }));

describe("page trajet", () => {
  it("affiche son titre", () => {
    render(<PageTrajet params={Promise.resolve({})} searchParams={Promise.resolve({})} />);
    expect(screen.getByRole("heading", { level: 1, name: "Planifier un trajet" })).toBeInTheDocument();
  });
});
