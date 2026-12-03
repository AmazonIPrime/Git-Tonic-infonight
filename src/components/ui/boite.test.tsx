import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Boite } from "./boite";

describe("Boite", () => {
  it("rend une div surface rembourrée par défaut, sans la classe nue rounded", () => {
    render(<Boite data-testid="b">Contenu</Boite>);
    const b = screen.getByTestId("b");
    expect(b.tagName).toBe("DIV");
    expect(b).toHaveClass("rounded-2xl", "bg-surface", "shadow-md", "p-4");
    expect(b).not.toHaveClass("rounded");
  });

  it.each([
    ["creux", "bg-creux/60"],
    ["accent", "from-accent-500/12"],
    ["danger", "bg-danger-fond"],
    ["prudence", "bg-prudence-fond"],
  ] as const)("prend le ton %s", (ton, classe) => {
    render(
      <Boite as="section" ton={ton} rembourrage="lg" aria-label="Boîte">
        Contenu
      </Boite>,
    );
    expect(screen.getByRole("region", { name: "Boîte" })).toHaveClass(classe, "p-5");
  });

  it("peut être un élément de liste sans rembourrage", () => {
    render(
      <ul>
        <Boite as="li" rembourrage="aucun" className="flex">
          Élément
        </Boite>
      </ul>,
    );
    expect(screen.getByRole("listitem")).toHaveClass("flex");
    expect(screen.getByRole("listitem")).not.toHaveClass("p-4");
  });
});
