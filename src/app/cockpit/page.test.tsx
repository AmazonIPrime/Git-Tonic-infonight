import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import PageCockpit from "./page";

describe("page Cockpit", () => {
  it("affiche son titre", () => {
    render(<PageCockpit />);
    expect(screen.getByRole("heading", { level: 1, name: "Cockpit" })).toBeInTheDocument();
  });
});
