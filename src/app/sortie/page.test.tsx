import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import PageSortie from "./page";

describe("page Préparer une sortie", () => {
  it("affiche son titre", () => {
    render(<PageSortie />);
    expect(screen.getByRole("heading", { level: 1, name: "Préparer une sortie" })).toBeInTheDocument();
  });
});
