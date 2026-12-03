import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import PageCockpit from "./page";

describe("page Cockpit", () => {
  it("affiche le titre et le lien vers la sortie", () => {
    render(<PageCockpit />);
    expect(screen.getByRole("heading", { name: "Cockpit explorateur" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Préparer une sortie" })).toHaveAttribute("href", "/sortie");
  });
});
