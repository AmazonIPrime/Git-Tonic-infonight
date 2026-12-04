import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { GRAPHIQUE, MiniGraphique, placerPoints, placerReference } from "./mini-graphique";

const mesure = (minute: number, tempsMedianMs: number, niveau: "bonne" | "moyenne" | "degradee" = "bonne") => ({
  date: `2026-12-04T00:${String(minute).padStart(2, "0")}:00.000Z`,
  tempsMedianMs,
  niveau,
});

describe("mini-graphique de vigilance", () => {
  it("place les points de gauche à droite, le plus lent en bas, sans diviser par zéro", () => {
    expect(placerPoints([300])).toEqual([{ x: GRAPHIQUE.largeur / 2, y: GRAPHIQUE.hauteur / 2 }]);
    expect(placerPoints([400, 400])).toEqual([
      { x: GRAPHIQUE.marge, y: GRAPHIQUE.hauteur / 2 },
      { x: GRAPHIQUE.largeur - GRAPHIQUE.marge, y: GRAPHIQUE.hauteur / 2 },
    ]);
    const [rapide, lent] = placerPoints([300, 600]);
    expect(rapide.y).toBe(GRAPHIQUE.marge);
    expect(lent.y).toBe(GRAPHIQUE.hauteur - GRAPHIQUE.marge);
    expect(placerReference([300, 300], 300)).toBe(GRAPHIQUE.hauteur / 2);
    expect(placerReference([300, 500], 400)).toBe(GRAPHIQUE.hauteur / 2);
  });

  it("le dit quand il n'y a aucun test", () => {
    render(<MiniGraphique tendance={{ serie: [], moyenneMs: null, ecartPourcent: null }} />);
    expect(screen.getByRole("img", { name: "Aucun test de vigilance enregistré." })).toHaveTextContent("Pas encore de courbe");
  });

  it("dessine un seul point sans ligne", () => {
    const { container } = render(<MiniGraphique tendance={{ serie: [mesure(1, 320)], moyenneMs: null, ecartPourcent: null }} />);
    expect(screen.getByRole("img", { name: /Un seul test/ })).toBeInTheDocument();
    expect(container.querySelectorAll("circle")).toHaveLength(1);
    expect(container.querySelector("polyline")).toBeNull();
    expect(container.querySelector("[data-role=moyenne]")).toBeNull();
  });

  it("dessine la courbe, marque les tests lents et la moyenne en tirets", () => {
    const serie = [mesure(1, 320), mesure(2, 350), mesure(3, 340), mesure(4, 650, "degradee")];
    const { container } = render(<MiniGraphique tendance={{ serie, moyenneMs: 337, ecartPourcent: 93 }} />);
    expect(screen.getByRole("img", { name: /4 derniers tests.*93 % plus lent que sa moyenne de 337 ms/ })).toBeInTheDocument();
    expect(container.querySelectorAll("circle")).toHaveLength(4);
    expect(container.querySelectorAll("[data-lent]")).toHaveLength(1);
    expect(container.querySelector("polyline")?.getAttribute("points")?.split(" ")).toHaveLength(4);
    expect(container.querySelector("[data-role=moyenne]")).toBeInTheDocument();
  });
});
