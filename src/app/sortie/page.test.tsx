import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import PageSortie from "./page";

vi.mock("./contenu", () => ({ ContenuSortie: () => null }));

describe("page Préparer une sortie", () => {
  it("affiche son titre", () => {
    render(<PageSortie params={Promise.resolve({})} searchParams={Promise.resolve({})} />);
    expect(screen.getByRole("heading", { level: 1, name: "Préparer une sortie" })).toBeInTheDocument();
  });
});
