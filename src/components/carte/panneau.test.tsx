import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Panneau } from "./panneau";

let horloge = 0;

beforeAll(() => {
  // jsdom n'implémente pas la capture du pointeur.
  HTMLElement.prototype.setPointerCapture = vi.fn();
});

beforeEach(() => {
  horloge = 0;
  // Horloge lente : seul l'écart compte dans ces tests.
  vi.spyOn(performance, "now").mockImplementation(() => (horloge += 200));
  // Feuille de 400 px dont l'en-tête fait 56 px : course de 344 px.
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (this: HTMLElement) {
    return this.tagName === "SECTION" ? 400 : 56;
  });
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const entete = () => screen.getByRole("button", { name: /Itinéraire/ });
const feuille = () => screen.getByRole("region", { name: "Itinéraire" });
const rendre = (ouvrirSur?: number) =>
  render(
    <Panneau titre="Itinéraire" resume="12 km" ouvrirSur={ouvrirSur}>
      <p>Détails</p>
    </Panneau>,
  );
const poser = (x: number, y: number) => fireEvent.pointerDown(entete(), { clientX: x, clientY: y, pointerId: 1, button: 0 });
const bouger = (x: number, y: number) => fireEvent.pointerMove(entete(), { clientX: x, clientY: y, pointerId: 1 });
const lever = (x: number, y: number) => fireEvent.pointerUp(entete(), { clientX: x, clientY: y, pointerId: 1 });

describe("Panneau (feuille du bas)", () => {
  it("est fermée au départ : en-tête seul, descendue ; le bouton l'ouvre et la referme", () => {
    rendre();
    expect(entete()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Détails")).toBeNull();
    expect(feuille()).toHaveClass("translate-y-[calc(100%-3.5rem)]");
    fireEvent.click(entete());
    expect(entete()).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Détails")).toBeInTheDocument();
    expect(feuille()).not.toHaveClass("translate-y-[calc(100%-3.5rem)]");
    fireEvent.click(entete());
    expect(screen.queryByText("Détails")).toBeNull();
  });

  it("se monte au doigt : suit le doigt, s'accroche ouverte, et le clic fantôme ne la referme pas", () => {
    rendre();
    poser(100, 700);
    bouger(100, 640);
    // Le contenu est monté dès le geste ; la course (344 px) se mesure au mouvement suivant.
    expect(screen.getByText("Détails")).toBeInTheDocument();
    bouger(100, 600);
    expect(feuille().style.translate).toBe("0 244px");
    expect(feuille().style.transition).toBe("none");
    bouger(100, 500);
    expect(feuille().style.translate).toBe("0 144px");
    lever(100, 500);
    expect(entete()).toHaveAttribute("aria-expanded", "true");
    expect(feuille().style.translate).toBe("");
    fireEvent.click(entete());
    expect(entete()).toHaveAttribute("aria-expanded", "true");
    // Le clic suivant, lui, referme.
    fireEvent.click(entete());
    expect(entete()).toHaveAttribute("aria-expanded", "false");
  });

  it("se descend au doigt, garde son contenu pendant l'accroche puis le démonte", () => {
    rendre(0);
    expect(entete()).toHaveAttribute("aria-expanded", "true");
    poser(100, 300);
    bouger(100, 360);
    bouger(100, 440);
    expect(feuille().style.translate).toBe("0 140px");
    lever(100, 440);
    expect(entete()).toHaveAttribute("aria-expanded", "false");
    // Accroche en cours : le contenu reste monté mais inerte.
    expect(screen.getByText("Détails").parentElement).toHaveAttribute("inert");
    // Un fin de transition étrangère (la flèche) ne démonte rien.
    fireEvent.transitionEnd(feuille(), { propertyName: "opacity" });
    expect(screen.getByText("Détails")).toBeInTheDocument();
    fireEvent.transitionEnd(feuille(), { propertyName: "translate" });
    expect(screen.queryByText("Détails")).toBeNull();
  });

  it("borne le glissement à la course de la feuille", () => {
    rendre(0);
    poser(100, 100);
    bouger(100, 130);
    bouger(100, 900);
    expect(feuille().style.translate).toBe("0 344px");
  });

  it("revient en place si le glissement est trop court, ou si le système reprend le geste", () => {
    rendre(0);
    poser(100, 300);
    bouger(100, 320);
    bouger(100, 330);
    lever(100, 330);
    expect(entete()).toHaveAttribute("aria-expanded", "true");
    expect(feuille().style.translate).toBe("");
    poser(100, 300);
    bouger(100, 360);
    bouger(100, 400);
    fireEvent.pointerCancel(entete(), { pointerId: 1 });
    expect(entete()).toHaveAttribute("aria-expanded", "true");
    expect(feuille().style.translate).toBe("");
  });

  it("bascule sur un coup de pouce court mais vif", () => {
    rendre(0);
    vi.spyOn(performance, "now").mockImplementation(() => (horloge += 5));
    poser(100, 300);
    bouger(100, 330);
    lever(100, 330);
    expect(entete()).toHaveAttribute("aria-expanded", "false");
  });

  it("ignore un glissement dans le mauvais sens ou de côté", () => {
    rendre(0);
    poser(100, 300);
    bouger(100, 200);
    lever(100, 200);
    poser(100, 300);
    bouger(220, 330);
    lever(220, 330);
    expect(entete()).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(entete());
    poser(100, 300);
    bouger(100, 400);
    lever(100, 400);
    expect(entete()).toHaveAttribute("aria-expanded", "false");
  });

  it("ne se tire pas sur grand écran, où le panneau est latéral", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    rendre();
    expect(entete()).toHaveAttribute("aria-expanded", "true");
    poser(100, 300);
    bouger(100, 400);
    lever(100, 400);
    expect(feuille().style.translate).toBe("");
    expect(entete()).toHaveAttribute("aria-expanded", "true");
  });

  it("s'ouvre quand la page le demande (nouvelle valeur)", () => {
    const { rerender } = rendre();
    expect(entete()).toHaveAttribute("aria-expanded", "false");
    rerender(
      <Panneau titre="Itinéraire" resume="12 km" ouvrirSur={1}>
        <p>Détails</p>
      </Panneau>,
    );
    expect(entete()).toHaveAttribute("aria-expanded", "true");
  });
});
