import { fireEvent, render, screen } from "@testing-library/react";
import type { AnchorHTMLAttributes } from "react";
import { describe, expect, it, vi } from "vitest";
import { CarteTrajet } from "./carte-trajet";
import type { VueTrajet } from "./vue";

// Lien Next réduit à un <a> : le test lit seulement si le clic a été retenu (preventDefault).
vi.mock("next/link", () => ({
  default: ({ href, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => <a href={href} {...rest} />,
}));

const TRAJET: VueTrajet = {
  id: 42,
  nom: "Sossusvlei par la crête",
  sousTitre: "hier · 12 points",
  stats: [
    { libelle: "Distance", valeur: "12,4 km" },
    { libelle: "Durée", valeur: "4 h 10" },
    { libelle: "D+", valeur: "+380 m" },
    { libelle: "D−", valeur: "−210 m" },
  ],
  resume: "Environ 4 h 10 de marche pour 12,4 km, 380 m de montée.",
  points: [
    { lat: -24.73, lon: 15.29 },
    { lat: -24.75, lon: 15.35 },
  ],
};

function afficher() {
  render(<CarteTrajet trajet={TRAJET} />);
  const lien = screen.getByRole("link", { name: "Lancer le GPS : Sossusvlei par la crête" });
  const carte = lien.closest("article")!;
  return { lien, carte };
}

/**
 * Appui (pointerdown) puis clic ; renvoie vrai si le lien aurait été suivi (clic non retenu par la carte).
 * Le clic est ensuite annulé au niveau de window : jsdom ne sait pas changer de document.
 */
function appuyer(element: Element, pointerType: string, position = { clientX: 5, clientY: 5 }) {
  fireEvent.pointerDown(element, { pointerType, ...position });
  let suivi = false;
  const relever = (e: Event) => {
    suivi = !e.defaultPrevented;
    e.preventDefault();
  };
  window.addEventListener("click", relever);
  fireEvent.click(element, position);
  window.removeEventListener("click", relever);
  return suivi;
}
const toucher = (element: Element, position?: { clientX: number; clientY: number }) => appuyer(element, "touch", position);

describe("carte d'un trajet", () => {
  it("affiche nom, date, stats, résumé et un seul lien vers la carte avec ce trajet", () => {
    const { lien, carte } = afficher();
    expect(screen.getByRole("heading", { level: 3, name: "Sossusvlei par la crête" })).toBeInTheDocument();
    expect(screen.getByText("hier · 12 points")).toBeInTheDocument();
    expect(screen.getByText("Environ 4 h 10 de marche pour 12,4 km, 380 m de montée.")).toBeInTheDocument();
    for (const [libelle, valeur] of [["Distance", "12,4 km"], ["Durée", "4 h 10"], ["D+", "+380 m"], ["D−", "−210 m"]]) {
      expect(screen.getByText(libelle).nextElementSibling).toHaveTextContent(valeur);
    }
    expect(lien).toHaveAttribute("href", "/carte?trajet=42");
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(carte).toHaveAttribute("data-ouvert", "false");
    expect(screen.getByTestId("apercu-trajet")).toBeInTheDocument();
  });

  it("s'ouvre au focus clavier et se referme en le perdant", () => {
    const { lien, carte } = afficher();
    fireEvent.focus(lien);
    expect(carte).toHaveAttribute("data-ouvert", "true");
    fireEvent.blur(lien);
    expect(carte).toHaveAttribute("data-ouvert", "false");
  });

  it("s'ouvre au survol de la souris, pas à celui d'un doigt", () => {
    const { carte } = afficher();
    fireEvent.pointerEnter(carte, { pointerType: "touch" });
    expect(carte).toHaveAttribute("data-ouvert", "false");
    fireEvent.pointerEnter(carte, { pointerType: "mouse" });
    expect(carte).toHaveAttribute("data-ouvert", "true");
    fireEvent.pointerLeave(carte, { pointerType: "mouse" });
    expect(carte).toHaveAttribute("data-ouvert", "false");
  });

  it("au toucher : le premier ouvre la carte, le second lance le GPS", () => {
    const { lien, carte } = afficher();
    expect(toucher(lien)).toBe(false);
    expect(carte).toHaveAttribute("data-ouvert", "true");
    expect(toucher(lien)).toBe(true);
  });

  it("au toucher, la pilule lance le GPS tout de suite", () => {
    const { lien, carte } = afficher();
    const pilule = screen.getByText("Lancer le GPS", { selector: "span[aria-hidden]" });
    vi.spyOn(pilule, "getBoundingClientRect").mockReturnValue({ left: 200, right: 330, top: 240, bottom: 284 } as DOMRect);
    expect(toucher(lien, { clientX: 250, clientY: 260 })).toBe(true);
    expect(carte).toHaveAttribute("data-ouvert", "false");
  });

  it("un clic de souris suit le lien sans détour", () => {
    const { lien } = afficher();
    expect(appuyer(lien, "mouse")).toBe(true);
  });

  it("ouverte au toucher, elle se referme quand on touche ailleurs", () => {
    const { lien, carte } = afficher();
    toucher(lien);
    fireEvent.pointerDown(carte, { pointerType: "touch" });
    expect(carte).toHaveAttribute("data-ouvert", "true");
    fireEvent.pointerDown(document.body, { pointerType: "touch" });
    expect(carte).toHaveAttribute("data-ouvert", "false");
  });
});
