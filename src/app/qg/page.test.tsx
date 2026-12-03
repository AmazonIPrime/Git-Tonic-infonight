import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import PageQg from "./page";

describe("page Télé-assistance et QG", () => {
  it("affiche son titre", () => {
    render(<PageQg />);
    expect(screen.getByRole("heading", { level: 1, name: "Télé-assistance et QG" })).toBeInTheDocument();
  });
});
