import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Alerte } from "./alerte";
import { BadgeNiveau } from "./badge-niveau";
import { NIVEAUX, type Niveau } from "./niveaux";

const TOUS = Object.keys(NIVEAUX) as Niveau[];

describe("BadgeNiveau", () => {
  it.each(TOUS)("affiche le mot et l'icône du niveau %s", (niveau) => {
    const { container } = render(<BadgeNiveau niveau={niveau} />);
    expect(screen.getByText(NIVEAUX[niveau].libelle)).toBeInTheDocument();
    expect(container.querySelector("svg")).toBeInTheDocument();
  });

  it("accepte un mot propre au chantier", () => {
    render(<BadgeNiveau niveau="prudence">À surveiller</BadgeNiveau>);
    expect(screen.getByText("À surveiller")).toHaveClass("bg-prudence-fond");
  });
});

describe("Alerte", () => {
  it.each([
    ["danger", "alert", "bg-danger-aplat"],
    ["prudence", "alert", "bg-prudence-fond"],
    ["ok", "status", "bg-ok-fond"],
    ["info", "status", "bg-surface"],
  ] as const)("donne au niveau %s le rôle %s et son habillage", (niveau, role, classe) => {
    render(<Alerte niveau={niveau}>Message</Alerte>);
    expect(screen.getByRole(role)).toHaveTextContent("Message");
    expect(screen.getByRole(role)).toHaveClass(classe);
  });

  it("affiche un titre et accepte un rôle forcé", () => {
    render(
      <Alerte niveau="danger" titre="Coup de chaleur" role="status" className="mt-2">
        Mets-toi à l&apos;ombre.
      </Alerte>,
    );
    const encart = screen.getByRole("status");
    expect(encart).toHaveClass("mt-2");
    expect(screen.getByText("Coup de chaleur")).toHaveClass("font-semibold");
    expect(screen.getByText("Mets-toi à l'ombre.")).toHaveClass("mt-0.5");
  });
});
