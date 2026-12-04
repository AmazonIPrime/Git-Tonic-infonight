import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import PageQg from "./page";

vi.mock("./contenu", () => ({ ContenuQg: () => null }));

describe("page Star Command", () => {
  it("affiche son titre et mène au téléphone et au test de vigilance", () => {
    render(<PageQg />);
    expect(screen.getByRole("heading", { level: 1, name: "Star Command" })).toBeInTheDocument();
    expect(screen.getByText(/Télé-assistance de l'explorateur/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ce téléphone" })).toHaveAttribute("href", "/qg/telephone");
    expect(screen.getByRole("link", { name: "Test de vigilance" })).toHaveAttribute("href", "/qg/vigilance");
  });
});
