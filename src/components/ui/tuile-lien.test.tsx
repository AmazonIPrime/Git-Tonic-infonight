import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TuileLien } from "./tuile-lien";

describe("TuileLien", () => {
  it.each(["tuile", "ligne", "rangee"] as const)("marque la page courante en variante %s", (variante) => {
    render(<TuileLien variante={variante} href="/trajet" titre="Planifier un trajet" resume="Carte, distance et dénivelé" icone="trace" actif />);
    const lien = screen.getByRole("link", { name: /Planifier un trajet/ });
    expect(lien).toHaveAttribute("aria-current", "page");
    expect(lien).toHaveAttribute("href", "/trajet");
    expect(screen.getByText("Tu es ici")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByText("Carte, distance et dénivelé")).toBeInTheDocument();
  });

  it.each(["tuile", "ligne", "rangee"] as const)("reste au repos en variante %s", (variante) => {
    render(<TuileLien variante={variante} href="/qg" titre="QG" icone="signal" />);
    expect(screen.getByRole("link", { name: "QG" })).not.toHaveAttribute("aria-current");
    expect(screen.queryByText("Tu es ici")).toBeNull();
  });

  it("est une tuile par défaut et prévient au clic", () => {
    const clic = vi.fn();
    render(<TuileLien href="/sante" titre="Santé" icone="thermometre" onClick={clic} />);
    const lien = screen.getByRole("link", { name: "Santé" });
    expect(lien).toHaveClass("min-h-24");
    lien.addEventListener("click", (e) => e.preventDefault(), { once: true });
    fireEvent.click(lien);
    expect(clic).toHaveBeenCalled();
  });
});
