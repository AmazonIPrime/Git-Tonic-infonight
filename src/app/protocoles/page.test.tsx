import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import PageProtocoles from "./page";

describe("page Protocoles et tâches", () => {
  it("affiche son titre", () => {
    render(<PageProtocoles />);
    expect(screen.getByRole("heading", { level: 1, name: "Protocoles et tâches" })).toBeInTheDocument();
  });
});
