import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CLASSES_PASTILLE, elementPastilleEtape, libellePastille, PastilleEtape, PastilleEtapeSvg } from "./pastille";

describe("pastille d'étape", () => {
  it("nomme l'étape par son numéro et son nom", () => {
    expect(libellePastille(2, "Puits")).toBe("Étape 2 : Puits");
    expect(libellePastille(3)).toBe("Étape 3");
  });

  it("reste neutre : encre et surface, jamais l'accent", () => {
    expect(CLASSES_PASTILLE).not.toMatch(/accent|blue/);
    expect(CLASSES_PASTILLE.split(" ")).toEqual(expect.arrayContaining(["bg-encre", "text-surface", "rounded-full"]));
  });

  it("s'affiche en image nommée, ou masquée quand le nom est déjà écrit à côté", () => {
    const { container } = render(
      <>
        <PastilleEtape numero={1} nom="Puits" className="ml-2" />
        <PastilleEtape numero={2} decorative />
      </>,
    );
    expect(screen.getByRole("img", { name: "Étape 1 : Puits" })).toHaveTextContent("1");
    expect(screen.getByRole("img", { name: "Étape 1 : Puits" })).toHaveClass("ml-2");
    const masquee = container.querySelector('[data-etape="2"]');
    expect(masquee).toHaveAttribute("aria-hidden", "true");
    expect(masquee).not.toHaveAttribute("role");
  });

  it("fournit un élément DOM pour MapLibre, qui ne laisse pas le toucher passer à la carte", () => {
    const element = elementPastilleEtape(4, "Dune 45");
    expect(element.textContent).toBe("4");
    expect(element.getAttribute("role")).toBe("img");
    expect(element.getAttribute("aria-label")).toBe("Étape 4 : Dune 45");
    expect(element.dataset.etape).toBe("4");
    const parent = document.createElement("div");
    const clicCarte = vi.fn();
    parent.addEventListener("click", clicCarte);
    parent.append(element);
    element.click();
    expect(clicCarte).not.toHaveBeenCalled();
  });

  it("se dessine dans le SVG de l'aperçu au point projeté", () => {
    const { container } = render(
      <svg>
        <PastilleEtapeSvg x={120} y={40} numero={3} />
      </svg>,
    );
    const groupe = container.querySelector('g[data-etape="3"]');
    expect(groupe?.querySelector("circle")).toHaveAttribute("cx", "120");
    expect(groupe?.querySelector("circle")).toHaveClass("fill-encre");
    expect(groupe?.querySelector("text")).toHaveTextContent("3");
  });
});
