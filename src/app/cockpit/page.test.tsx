import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import PageCockpit from "./page";

vi.mock("./contenu", () => ({ ContenuCockpit: () => null }));

describe("page Cockpit", () => {
  it("affiche son titre", () => {
    render(<PageCockpit params={Promise.resolve({})} searchParams={Promise.resolve({})} />);
    expect(screen.getByRole("heading", { level: 1, name: "Cockpit" })).toBeInTheDocument();
  });
});
