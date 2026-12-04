import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ApercuTrajet } from "./apercu-trajet";

describe("aperçu d'un trajet", () => {
  it("pose les tuiles claires et sombres, le tracé, les extrémités et la mention des sources", () => {
    const { container } = render(
      <ApercuTrajet
        points={[
          { lat: -24.73, lon: 15.29 },
          { lat: -24.8, lon: 15.4 },
        ]}
      />,
    );
    const tuiles = container.querySelectorAll<HTMLElement>("[data-tuile]");
    expect(tuiles.length).toBeGreaterThan(0);
    const style = tuiles[0].getAttribute("style") ?? "";
    expect(style).toMatch(/--tuile-clair: url\("https:\/\/server\.arcgisonline\.com\/ArcGIS\/rest\/services\/World_Topo_Map\/MapServer\/tile\/\d+\/\d+\/\d+"\)/);
    expect(style).toMatch(/--tuile-sombre: url\("https:\/\/server\.arcgisonline\.com\/ArcGIS\/rest\/services\/Canvas\/World_Dark_Gray_Base\//);
    expect(style).toMatch(/width: calc\(53\.333% \+ 1px\)/);
    const traces = container.querySelectorAll("path");
    expect(traces).toHaveLength(2);
    expect(traces[1]).toHaveClass("stroke-accent-500");
    expect(traces[1].getAttribute("d")).toMatch(/^M[\d.]+ [\d.]+ L[\d.]+ [\d.]+$/);
    expect(container.querySelector('[data-extremite="depart"]')).toBeInTheDocument();
    expect(container.querySelector('[data-extremite="arrivee"]')).toBeInTheDocument();
    expect(screen.getByText("© Esri © OpenStreetMap")).toBeInTheDocument();
  });

  it("numérote les étapes sur le tracé, à l'encre", () => {
    const { container } = render(
      <ApercuTrajet
        points={[
          { lat: -24.73, lon: 15.29 },
          { lat: -24.75, lon: 15.35 },
          { lat: -24.8, lon: 15.4 },
        ]}
        etapes={[
          { lat: -24.75, lon: 15.35 },
          { lat: -24.8, lon: 15.4 },
        ]}
      />,
    );
    const pastilles = container.querySelectorAll("g[data-etape]");
    expect([...pastilles].map((g) => g.textContent)).toEqual(["1", "2"]);
    expect(pastilles[0].querySelector("circle")).toHaveClass("fill-encre");
  });

  it("reste un simple fond sans aucun point", () => {
    const { container } = render(<ApercuTrajet points={[]} className="extra" />);
    expect(screen.getByTestId("apercu-trajet")).toHaveClass("extra");
    expect(container.querySelector("svg")).toBeNull();
    expect(screen.queryByText(/OpenStreetMap/)).toBeNull();
  });
});
