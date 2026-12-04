import { fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import { MAX_ETAPES } from "@/lib/domain/etapes";
import { BoutonAjouterEtape } from "./bouton-ajouter-etape";

const ajouter = () => screen.getByRole("button", { name: "Ajouter une étape" });

function rappels() {
  return { surRechercher: vi.fn(), surChoisirSurCarte: vi.fn(), surLieuEnregistre: vi.fn() };
}

describe("BoutonAjouterEtape", () => {
  it("est un bouton neutre, replié par défaut", () => {
    render(<BoutonAjouterEtape nombre={0} {...rappels()} />);
    expect(ajouter()).toHaveAttribute("aria-expanded", "false");
    expect(ajouter().className).not.toMatch(/accent/);
    expect(ajouter()).toHaveClass("bg-surface", "min-h-11", "w-full");
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it.each([
    ["Rechercher une adresse", "surRechercher"],
    ["Choisir sur la carte", "surChoisirSurCarte"],
    ["Lieu enregistré", "surLieuEnregistre"],
  ] as const)("propose « %s », appelle son rappel et se referme", (nom, rappel) => {
    const r = rappels();
    render(<BoutonAjouterEtape nombre={2} {...r} />);
    fireEvent.click(ajouter());
    expect(ajouter()).toHaveAttribute("aria-expanded", "true");
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    fireEvent.click(screen.getByRole("button", { name: new RegExp(nom) }));
    expect(r[rappel]).toHaveBeenCalledOnce();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("masque un choix dont le rappel n'est pas fourni", () => {
    render(<BoutonAjouterEtape nombre={0} surRechercher={vi.fn()} surChoisirSurCarte={vi.fn()} />);
    fireEvent.click(ajouter());
    expect(screen.queryByRole("button", { name: /Lieu enregistré/ })).not.toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });

  it("est inactif sans aucun choix possible", () => {
    render(<BoutonAjouterEtape nombre={0} />);
    expect(ajouter()).toBeDisabled();
  });

  it("se referme au second appui et à Échap, focus rendu au bouton", () => {
    render(<BoutonAjouterEtape nombre={0} {...rappels()} />);
    fireEvent.click(ajouter());
    fireEvent.click(ajouter());
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    // Échap fermé : rien à faire, l'événement continue (le panneau parent peut se fermer).
    const parent = vi.fn();
    const { container } = render(
      <div onKeyDown={parent}>
        <BoutonAjouterEtape nombre={0} surRechercher={vi.fn()} />
      </div>,
    );
    const second = container.querySelector("button") as HTMLButtonElement;
    fireEvent.keyDown(second, { key: "Escape" });
    expect(parent).toHaveBeenCalledOnce();
    fireEvent.click(second);
    fireEvent.keyDown(screen.getByRole("button", { name: /Rechercher une adresse/ }), { key: "Escape" });
    expect(parent).toHaveBeenCalledOnce();
    expect(container.querySelector("ul")).toBeNull();
    expect(document.activeElement).toBe(second);
    fireEvent.click(second);
    fireEvent.keyDown(second, { key: "Enter" });
    expect(container.querySelector("ul")).not.toBeNull();
  });

  it(`au maximum (${MAX_ETAPES}), est inactif et dit pourquoi, raison lue avec le bouton`, () => {
    render(<BoutonAjouterEtape nombre={MAX_ETAPES} {...rappels()} />);
    // Reste atteignable au clavier pour que la raison soit lue (aria-disabled plutôt que disabled).
    expect(ajouter()).toHaveAttribute("aria-disabled", "true");
    expect(ajouter()).toHaveAccessibleDescription("8 étapes au maximum.");
    fireEvent.click(ajouter());
    expect(ajouter()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("transmet sa référence (objet ou fonction) pour que le parent y rende le focus", () => {
    const objet = createRef<HTMLButtonElement>();
    const { unmount } = render(<BoutonAjouterEtape nombre={0} surRechercher={vi.fn()} ref={objet} />);
    expect(objet.current).toBe(ajouter());
    unmount();
    const fonction = vi.fn();
    render(<BoutonAjouterEtape nombre={0} surRechercher={vi.fn()} ref={fonction} />);
    expect(fonction).toHaveBeenCalledWith(ajouter());
  });

  it("rend le focus au bouton après un choix (l'option disparaît)", () => {
    render(<BoutonAjouterEtape nombre={0} {...rappels()} />);
    fireEvent.click(ajouter());
    const option = screen.getByRole("button", { name: /Choisir sur la carte/ });
    option.focus();
    fireEvent.click(option);
    expect(document.activeElement).toBe(ajouter());
  });

  it("se replie quand le maximum est atteint pendant qu'il est ouvert, et ne se rouvre pas seul", () => {
    const r = rappels();
    const { rerender } = render(<BoutonAjouterEtape nombre={7} {...r} />);
    fireEvent.click(ajouter());
    rerender(<BoutonAjouterEtape nombre={MAX_ETAPES} {...r} />);
    expect(ajouter()).toHaveAttribute("aria-expanded", "false");
    rerender(<BoutonAjouterEtape nombre={7} {...r} />);
    expect(ajouter()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("ne pointe aria-controls que vers une liste affichée", () => {
    render(<BoutonAjouterEtape nombre={0} {...rappels()} />);
    expect(ajouter()).not.toHaveAttribute("aria-controls");
    fireEvent.click(ajouter());
    const id = ajouter().getAttribute("aria-controls");
    expect(id).not.toBeNull();
    expect(document.getElementById(id as string)).toBe(screen.getByRole("list"));
  });
});
