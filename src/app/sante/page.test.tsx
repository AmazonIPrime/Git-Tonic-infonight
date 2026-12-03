import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import PageSante from "./page";

describe("page Environnement et santé", () => {
  it("affiche son titre", () => {
    render(<PageSante />);
    expect(screen.getByRole("heading", { level: 1, name: "Environnement et santé" })).toBeInTheDocument();
  });
});
