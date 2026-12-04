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

  it("marque la tuile active en neutre (fond creux, filet marqué), sans teinte d'accent", () => {
    const { container } = render(<TuileLien href="/trajet" titre="Trajet" icone="trace" actif />);
    const lien = screen.getByRole("link", { name: /Trajet/ });
    expect(lien).toHaveClass("bg-creux");
    expect(container.innerHTML).not.toMatch(/accent/);
  });

  it.each(["tuile", "ligne", "rangee"] as const)("reste au repos en variante %s", (variante) => {
    render(<TuileLien variante={variante} href="/qg" titre="QG" icone="signal" />);
    expect(screen.getByRole("link", { name: "QG" })).not.toHaveAttribute("aria-current");
    expect(screen.queryByText("Tu es ici")).toBeNull();
  });

  it("est une tuile par défaut, rangée de 56 px sur téléphone, et prévient au clic", () => {
    const clic = vi.fn();
    const { container } = render(<TuileLien href="/sante" titre="Santé" resume="Chaleur et constantes" icone="thermometre" onClick={clic} />);
    const lien = screen.getByRole("link", { name: /Santé/ });
    expect(lien).toHaveClass("min-h-14", "sm:min-h-24", "sm:flex-col");
    // Sur téléphone, le titre seul : le résumé n'apparaît que sur un écran large et haut ; un chevron termine la rangée.
    expect(screen.getByText("Chaleur et constantes")).toHaveClass("hidden", "spacieux:block");
    expect(container.querySelectorAll("svg")).toHaveLength(2);
    lien.addEventListener("click", (e) => e.preventDefault(), { once: true });
    fireEvent.click(lien);
    expect(clic).toHaveBeenCalled();
  });
});
