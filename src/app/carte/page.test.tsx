import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import PageCarte from "./page";

vi.mock("./contenu", () => ({ ContenuCarte: () => null }));

describe("page carte", () => {
  it("garde un titre pour les lecteurs d'écran", () => {
    render(<PageCarte params={Promise.resolve({})} searchParams={Promise.resolve({})} />);
    expect(screen.getByRole("heading", { level: 1, name: "Carte" })).toHaveClass("sr-only");
  });
});
