import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import PageVigilance from "./page";

vi.mock("./contenu", () => ({ ContenuVigilance: () => null }));

describe("page du test de vigilance", () => {
  it("affiche son titre et ramène au QG", () => {
    render(<PageVigilance />);
    expect(screen.getByRole("heading", { level: 1, name: "Test de vigilance" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Star Command" })).toHaveAttribute("href", "/qg");
  });
});
