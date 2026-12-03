import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import PageProtocoles from "./page";

vi.mock("./contenu", () => ({ ContenuProtocoles: () => null }));

describe("page Protocoles et tâches", () => {
  it("affiche son titre", () => {
    render(<PageProtocoles params={Promise.resolve({})} searchParams={Promise.resolve({})} />);
    expect(screen.getByRole("heading", { level: 1, name: "Protocoles et tâches" })).toBeInTheDocument();
  });
});
