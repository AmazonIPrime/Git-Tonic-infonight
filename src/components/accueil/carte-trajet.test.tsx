import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CarteTrajet } from "./carte-trajet";
import type { VueTrajet } from "./vue";

vi.mock("@/app/trajet/actions", () => ({ supprimerUnTrajet: vi.fn() }));

const TRAJET: VueTrajet = {
  id: 42,
  nom: "De 12 Sam Nujoma Avenue, Walvis Bay à Sossusvlei, Hardap",
  titre: "Sam Nujoma Avenue → Sossusvlei",
  detail: "De 12 Sam Nujoma Avenue, Walvis Bay à Sossusvlei, Hardap",
  sousTitre: "hier · 2 étapes",
  stats: [
    { libelle: "Distance", valeur: "12,4 km" },
    { libelle: "Durée", valeur: "4 h 10" },
    { libelle: "D+", valeur: "+380 m" },
    { libelle: "D−", valeur: "−210 m" },
  ],
  note: null,
  points: [
    { lat: -24.73, lon: 15.29 },
    { lat: -24.75, lon: 15.35 },
    { lat: -24.8, lon: 15.4 },
  ],
  etapes: [{ lat: -24.75, lon: 15.35 }],
};

describe("carte d'un trajet", () => {
  it("titre d'une ligne, nom complet en sous-titre, ligne discrète et mesures en boîtes", () => {
    render(<CarteTrajet trajet={TRAJET} />);
    const carte = screen.getByRole("article", { name: "Sam Nujoma Avenue → Sossusvlei" });
    const titre = within(carte).getByRole("heading", { level: 3 });
    expect(titre).toHaveClass("truncate", "font-semibold");
    expect(titre).toHaveAttribute("title", TRAJET.nom);
    expect(within(carte).getByText(TRAJET.detail as string)).toHaveClass("truncate");
    expect(within(carte).getByText("hier · 2 étapes")).toBeInTheDocument();
    // Les étapes sont numérotées sur l'aperçu, comme sur la carte.
    expect(carte.querySelector('g[data-etape="1"]')).toHaveTextContent("1");
    const mesures = carte.querySelector('dl[aria-label="Mesures du trajet"]') as HTMLElement;
    expect([...mesures.querySelectorAll("dt")].map((d) => d.textContent)).toEqual(["Distance", "Durée", "D+", "D−"]);
    for (const dd of mesures.querySelectorAll("dd")) expect(dd).toHaveClass("tabular-nums", "whitespace-nowrap", "font-semibold");
    expect(screen.getByTestId("apercu-trajet")).toBeInTheDocument();
    expect(within(carte).queryByText(/Altitudes/)).toBeNull();
  });

  it("« Lancer le GPS » est un bouton du kit qui mène à /carte?trajet=<id>, à côté de la corbeille", () => {
    render(<CarteTrajet trajet={TRAJET} />);
    const lien = screen.getByRole("link", { name: /^Lancer le GPS\s?: Sam Nujoma Avenue → Sossusvlei$/ });
    expect(lien).toHaveAttribute("href", "/carte?trajet=42");
    expect(lien).toHaveClass("rounded-lg", "bg-encre");
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Supprimer le trajet Sam Nujoma Avenue → Sossusvlei" })).toBeInTheDocument();
  });

  it("nom court sans sous-titre, et réserve sur les altitudes quand il en manque", () => {
    render(<CarteTrajet trajet={{ ...TRAJET, titre: "Dune 45", nom: "Dune 45", detail: null, note: "Altitudes en partie indisponibles." }} />);
    const carte = screen.getByRole("article", { name: "Dune 45" });
    expect(carte.querySelectorAll("p.truncate")).toHaveLength(0);
    expect(within(carte).getByText("Altitudes en partie indisponibles.")).toBeInTheDocument();
  });
});
