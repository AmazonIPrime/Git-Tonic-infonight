import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { CHANTIERS } from "@/components/navigation";
import { MenuRapide } from "./menu-rapide";

let chemin = "/trajet";
vi.mock("next/navigation", () => ({ usePathname: () => chemin }));

beforeAll(() => {
  // jsdom n'implémente ni showModal ni close : comportement minimal du dialog natif.
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    if (!this.open) return;
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
});

const boutonMenu = () => screen.getByRole("button", { name: "Menu" });
const dialogue = () => document.getElementById("menu-rapide") as HTMLDialogElement;
/** Clic sur un lien sans laisser jsdom tenter une vraie navigation. */
const toucher = (el: HTMLElement) => el.addEventListener("click", (e) => e.preventDefault(), { once: true });

function ouvrir() {
  fireEvent.click(boutonMenu());
  expect(dialogue().open).toBe(true);
}

describe("MenuRapide", () => {
  it("s'ouvre sur toutes les pages, la page courante en évidence et sous le focus", () => {
    chemin = "/trajet";
    render(<MenuRapide />);
    expect(boutonMenu()).toHaveAttribute("aria-expanded", "false");
    expect(dialogue().open).toBe(false);
    ouvrir();
    expect(boutonMenu()).toHaveAttribute("aria-expanded", "true");
    const liens = screen.getAllByRole("link");
    expect(liens.map((l) => l.getAttribute("href"))).toEqual(["/", "/carte", ...CHANTIERS.map((c) => c.href)]);
    const courant = screen.getByRole("link", { name: /Planifier un trajet/ });
    expect(courant).toHaveAttribute("aria-current", "page");
    expect(courant).toHaveFocus();
    expect(liens.filter((l) => l.hasAttribute("aria-current"))).toHaveLength(1);
  });

  it("offre la bascule du mode sombre en haut du panneau, sans fermer le menu", () => {
    chemin = "/trajet";
    render(<MenuRapide />);
    ouvrir();
    const bascule = screen.getByRole("button", { name: "Mode sombre" });
    expect(dialogue()).toContainElement(bascule);
    fireEvent.click(bascule);
    expect(document.documentElement).toHaveClass("sombre");
    expect(dialogue().open).toBe(true);
    fireEvent.click(bascule);
    expect(document.documentElement).not.toHaveClass("sombre");
  });

  it("reste ouvert au clic dans le contenu et se ferme au clic sur le fond", () => {
    render(<MenuRapide />);
    ouvrir();
    fireEvent.click(screen.getByRole("heading", { name: "Aller à" }));
    expect(dialogue().open).toBe(true);
    fireEvent.click(dialogue());
    expect(dialogue().open).toBe(false);
    expect(boutonMenu()).toHaveAttribute("aria-expanded", "false");
  });

  it("se ferme par son bouton et après le choix d'une tuile", () => {
    render(<MenuRapide />);
    ouvrir();
    fireEvent.click(screen.getByRole("button", { name: "Fermer le menu" }));
    expect(dialogue().open).toBe(false);

    ouvrir();
    const qg = screen.getByRole("link", { name: /Télé-assistance et QG/ });
    toucher(qg);
    fireEvent.click(qg);
    expect(dialogue().open).toBe(false);
  });

  it("se ferme quand la page change, et met l'accueil en évidence à la racine", () => {
    chemin = "/";
    const { rerender } = render(<MenuRapide />);
    ouvrir();
    expect(screen.getByRole("link", { name: /Accueil/ })).toHaveAttribute("aria-current", "page");
    chemin = "/qg";
    rerender(<MenuRapide />);
    expect(dialogue().open).toBe(false);
    expect(boutonMenu()).toHaveAttribute("aria-expanded", "false");
  });

  it("suit une fermeture native du dialog (Échap : cancel puis close, simulés car jsdom ne gère pas la touche)", () => {
    render(<MenuRapide />);
    ouvrir();
    act(() => {
      dialogue().dispatchEvent(new Event("cancel", { cancelable: true }));
      dialogue().close();
    });
    expect(dialogue().open).toBe(false);
    expect(boutonMenu()).toHaveAttribute("aria-expanded", "false");
  });

  it("sur une page inconnue (404), ne marque aucune page courante et place le focus sur la première tuile", () => {
    chemin = "/nimporte-quoi";
    render(<MenuRapide />);
    ouvrir();
    const liens = screen.getAllByRole("link");
    expect(liens.filter((l) => l.hasAttribute("aria-current"))).toHaveLength(0);
    expect(screen.queryByText("Tu es ici")).not.toBeInTheDocument();
    expect(liens[0]).toHaveAttribute("href", "/");
    expect(liens[0]).toHaveFocus();
  });

  it("en icône seule (en-tête de la carte), garde son nom accessible et marque la carte comme page courante", () => {
    chemin = "/carte";
    render(<MenuRapide iconeSeule />);
    expect(boutonMenu()).toHaveClass("size-12");
    expect(boutonMenu()).toHaveTextContent(/^Menu$/);
    ouvrir();
    expect(screen.getByRole("link", { name: /^Carte/ })).toHaveAttribute("aria-current", "page");
  });

  it("ne fait rien si on le ferme déjà fermé", () => {
    render(<MenuRapide />);
    const fermeture = vi.fn();
    dialogue().addEventListener("close", fermeture);
    fireEvent.click(dialogue());
    expect(fermeture).not.toHaveBeenCalled();
  });
});
