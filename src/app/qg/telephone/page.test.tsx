import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import PageTelephone, { metadata } from "./page";

vi.mock("@/components/teleassistance/reglages", () => ({ ReglagesTelephone: () => <p>Réglages du téléphone</p> }));

describe("page « Ce téléphone »", () => {
  it("titre la page et mène au QG et au test de vigilance", () => {
    render(<PageTelephone />);
    expect(screen.getByRole("heading", { level: 1, name: "Ce téléphone" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Star Command" }).getAttribute("href")).toBe("/qg");
    expect(screen.getByRole("link", { name: "Test de vigilance" }).getAttribute("href")).toBe("/qg/vigilance");
    expect(screen.getByText("Réglages du téléphone")).toBeInTheDocument();
    expect(metadata.title).toBe("Ce téléphone : télé-assistance");
  });
});
