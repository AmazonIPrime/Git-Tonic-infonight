import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Bouton, classesBouton } from "./bouton";

describe("Bouton", () => {
  it("vaut type « button » par défaut et transmet type « submit »", () => {
    render(
      <>
        <Bouton>Annuler</Bouton>
        <Bouton type="submit">Envoyer</Bouton>
      </>,
    );
    expect(screen.getByRole("button", { name: "Annuler" })).toHaveAttribute("type", "button");
    expect(screen.getByRole("button", { name: "Envoyer" })).toHaveAttribute("type", "submit");
  });

  it("rend son icône, ses classes et reste désactivable", () => {
    const clic = vi.fn();
    const { container } = render(
      <Bouton icone="localiser" variante="primaire" className="mt-3" disabled onClick={clic}>
        Me localiser
      </Bouton>,
    );
    const bouton = screen.getByRole("button", { name: "Me localiser" });
    expect(container.querySelector("svg")).toBeInTheDocument();
    expect(bouton).toHaveClass("bg-encre", "mt-3");
    expect(bouton).toBeDisabled();
    fireEvent.click(bouton);
    expect(clic).not.toHaveBeenCalled();
  });
});

describe("classesBouton", () => {
  it.each([
    ["primaire", "bg-encre"],
    ["secondaire", "bg-surface"],
    ["discret", "bg-transparent"],
    ["danger", "text-danger"],
  ] as const)("habille la variante %s", (variante, classe) => {
    expect(classesBouton({ variante }).split(" ")).toContain(classe);
  });

  it.each(["primaire", "secondaire", "discret", "danger"] as const)("reste sans bleu ni dégradé en variante %s", (variante) => {
    const classes = classesBouton({ variante });
    expect(classes).not.toMatch(/accent|bg-linear|from-|to-/);
    expect(classes.split(" ")).toContain("rounded-lg");
  });

  it("habille le principal d'un aplat encre, texte couleur surface (inversé en sombre par les jetons)", () => {
    expect(classesBouton({ variante: "primaire" }).split(" ")).toEqual(expect.arrayContaining(["bg-encre", "text-surface", "border-encre", "font-semibold"]));
  });

  it.each([
    ["md", "min-h-11"],
    ["lg", "sm:min-h-14"],
    ["icone", "size-11"],
  ] as const)("dimensionne la taille %s", (taille, classe) => {
    expect(classesBouton({ taille }).split(" ")).toContain(classe);
  });

  it("garde 44 px au moins sur téléphone, grand bouton compris", () => {
    expect(classesBouton({ taille: "lg" }).split(" ")).toEqual(expect.arrayContaining(["min-h-12", "text-base", "sm:text-lg"]));
  });

  it("est secondaire et moyen par défaut, en pleine largeur sur demande, sans la classe nue rounded", () => {
    const parDefaut = classesBouton().split(" ");
    expect(parDefaut).toEqual(expect.arrayContaining(["bg-surface", "min-h-11"]));
    expect(parDefaut).not.toContain("w-full");
    expect(parDefaut).not.toContain("rounded");
    expect(classesBouton({ pleineLargeur: true }).split(" ")).toContain("w-full");
  });
});
