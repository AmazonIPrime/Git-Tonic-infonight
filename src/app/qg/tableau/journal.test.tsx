import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { entreeDeTest } from "./etat-de-test";
import { Journal } from "./journal";

const JOURNAL = [
  entreeDeTest({ id: "sos:4", type: "sos", titre: "SOS", gravite: "alerte", idEvenement: 4, position: { lat: -24.75, lon: 15.3 } }),
  entreeDeTest({ id: "relance:2", type: "relance_sans_reponse", titre: "Relance sans réponse", gravite: "surveiller" }),
  entreeDeTest({ id: "checkin:9", type: "checkin", titre: "« Je vais bien »", detail: "depuis le téléphone" }),
  entreeDeTest({
    id: "chute:3",
    type: "chute",
    titre: "Chute",
    gravite: "alerte",
    clos: { le: "2026-12-04T00:55:00.000Z", par: "explorateur" },
    acquittement: { par: "Marie", le: "2026-12-04T00:52:00.000Z" },
  }),
  entreeDeTest({ id: "test:7", type: "test", titre: "Test de vigilance : 320 ms" }),
];

function afficher(operateur = "Marie", enCours: number | null = null) {
  const surClore = vi.fn();
  render(<Journal journal={JOURNAL} operateur={operateur} enCours={enCours} surClore={surClore} />);
  return surClore;
}

function titres() {
  return within(screen.getByRole("list", { name: "Entrées du journal" }))
    .getAllByRole("listitem")
    .map((li) => li.querySelector("p")?.textContent);
}

describe("journal du QG", () => {
  it("liste tout, marque les entrées graves, la position, la prise en charge et la clôture", () => {
    afficher();
    expect(titres()).toEqual(["SOSAlerte", "Relance sans réponseÀ surveiller", "« Je vais bien »", "ChuteAlerte", "Test de vigilance : 320 ms"]);
    expect(screen.getByText("Position -24.75000, 15.30000")).toBeInTheDocument();
    expect(screen.getByText("depuis le téléphone")).toBeInTheDocument();
    expect(screen.getByText(/Pris en charge par Marie/)).toBeInTheDocument();
    expect(screen.getByText(/Clos par explorateur/)).toBeInTheDocument();
  });

  it("filtre par alertes, signes de vie et vigilance", () => {
    afficher();
    fireEvent.click(screen.getByRole("button", { name: "Alertes" }));
    expect(screen.getByRole("button", { name: "Alertes" })).toHaveAttribute("aria-pressed", "true");
    expect(titres()).toEqual(["SOSAlerte", "Relance sans réponseÀ surveiller", "ChuteAlerte"]);
    fireEvent.click(screen.getByRole("button", { name: "Signes de vie" }));
    expect(titres()).toEqual(["« Je vais bien »"]);
    fireEvent.click(screen.getByRole("button", { name: "Vigilance" }));
    expect(titres()).toEqual(["Test de vigilance : 320 ms"]);
  });

  it("clôt un SOS encore ouvert", () => {
    const surClore = afficher();
    fireEvent.click(screen.getByRole("button", { name: "Clore : SOS" }));
    expect(surClore).toHaveBeenCalledWith(4);
  });

  it("bloque la clôture sans opérateur et montre l'envoi en cours", () => {
    afficher("", null);
    expect(screen.getByRole("button", { name: "Clore : SOS" })).toBeDisabled();
  });

  it("montre l'envoi de la clôture", () => {
    afficher("Marie", 4);
    expect(screen.getByRole("button", { name: "Clore : SOS" })).toHaveTextContent("Envoi…");
  });

  it("dit honnêtement quand rien n'a été reçu", () => {
    render(<Journal journal={[]} operateur="Marie" enCours={null} surClore={vi.fn()} />);
    expect(screen.getByText(/Le journal est vide/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Vigilance" }));
    expect(screen.getByText("Aucun test de vigilance passé.")).toBeInTheDocument();
  });
});
