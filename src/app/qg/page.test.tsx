import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import PageQg from "./page";

vi.mock("./contenu", () => ({ ContenuQg: () => null }));

describe("page Télé-assistance et QG", () => {
  it("affiche son titre", () => {
    render(<PageQg />);
    expect(screen.getByRole("heading", { level: 1, name: "Télé-assistance et QG" })).toBeInTheDocument();
  });
});
