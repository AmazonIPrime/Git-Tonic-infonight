import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import PageSante from "./page";

vi.mock("./contenu", () => ({ ContenuSante: () => null }));

describe("page Environnement et santé", () => {
  it("affiche son titre", () => {
    render(<PageSante params={Promise.resolve({})} searchParams={Promise.resolve({})} />);
    expect(screen.getByRole("heading", { level: 1, name: "Environnement et santé" })).toBeInTheDocument();
  });
});
