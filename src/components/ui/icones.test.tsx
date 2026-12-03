import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Icone, NOMS_ICONES } from "./icones";

describe("Icone", () => {
  it.each(NOMS_ICONES)("dessine « %s » en svg décoratif à la taille demandée", (nom) => {
    const { container } = render(<Icone nom={nom} taille={32} className="text-encre" />);
    const svg = container.querySelector("svg");
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(svg).toHaveAttribute("width", "32");
    expect(svg).toHaveAttribute("height", "32");
    expect(svg).toHaveClass("shrink-0", "text-encre");
    expect(svg?.childElementCount).toBeGreaterThan(0);
  });

  it("mesure 20 px par défaut", () => {
    const { container } = render(<Icone nom="menu" />);
    expect(container.querySelector("svg")).toHaveAttribute("width", "20");
  });
});
