import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CHANTIERS } from "@/components/navigation";
import PageIntrouvable, { metadata } from "./not-found";

describe("page introuvable", () => {
  it("annonce l'erreur et redonne une carte vers chaque page", () => {
    render(<PageIntrouvable />);
    expect(screen.getByRole("heading", { level: 1, name: "404 : mauvaise donne" })).toBeInTheDocument();
    for (const c of CHANTIERS) expect(screen.getByRole("link", { name: c.titre })).toHaveAttribute("href", c.href);
    expect(screen.getByRole("link", { name: /accueil/ })).toHaveAttribute("href", "/");
    expect(metadata.title).toContain("introuvable");
  });
});
