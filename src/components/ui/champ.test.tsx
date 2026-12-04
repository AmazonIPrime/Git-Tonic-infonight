import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Champ, ChampChoix, classesChamp } from "./champ";

describe("Champ", () => {
  it("se trouve par son libellé, sans description quand il n'y a rien à dire", () => {
    render(<Champ libelle="Nom" name="nom" required />);
    const champ = screen.getByLabelText("Nom");
    expect(champ).toHaveAttribute("name", "nom");
    expect(champ).not.toHaveAttribute("aria-invalid");
    expect(champ).not.toHaveAttribute("aria-describedby");
  });

  it("relie l'aide et l'erreur au champ", () => {
    render(<Champ libelle="Nom du trajet" aide="80 caractères au plus" erreur="Nom obligatoire" />);
    const champ = screen.getByLabelText("Nom du trajet");
    expect(champ).toHaveAttribute("aria-invalid", "true");
    expect(champ).toHaveAccessibleDescription("80 caractères au plus Nom obligatoire");
    expect(champ).toHaveClass("border-danger");
  });
});

describe("ChampChoix", () => {
  it("propose ses options sous son libellé", () => {
    render(
      <ChampChoix libelle="Type" name="type" defaultValue="camp" aide="Type de lieu">
        <option value="camp">Camp</option>
        <option value="repere">Repère</option>
      </ChampChoix>,
    );
    const liste = screen.getByLabelText("Type");
    expect(liste).toHaveValue("camp");
    expect(screen.getAllByRole("option")).toHaveLength(2);
    expect(liste).toHaveAccessibleDescription("Type de lieu");
  });

  it("signale une erreur", () => {
    render(
      <ChampChoix libelle="Type" erreur="Choisis un type">
        <option value="">—</option>
      </ChampChoix>,
    );
    expect(screen.getByLabelText("Type")).toHaveAttribute("aria-invalid", "true");
  });
});

describe("classesChamp", () => {
  it("borde en ligne-forte, ou en danger en cas d'erreur", () => {
    expect(classesChamp()).toContain("border-ligne-forte");
    expect(classesChamp(true)).toContain("border-danger");
  });

  it("écrit en 17 px (text-base) : jamais sous 16 px, sinon iOS zoome au focus", () => {
    expect(classesChamp().split(" ")).toContain("text-base");
  });
});
