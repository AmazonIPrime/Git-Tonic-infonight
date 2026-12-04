import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Affichage } from "./etapes";
import { ResumeItineraire } from "./resume-itineraire";

const enregistrer = vi.hoisted(() => vi.fn());
vi.mock("../trajet/actions", () => ({ enregistrer }));

const resume = { distanceM: 22_500, deniveleMonteeM: 323.2, deniveleDescenteM: 151, dureeH: 4.6, altitudesIncompletes: true };
/** 450 points : plus que les 200 acceptés à l'enregistrement. */
const points = Array.from({ length: 450 }, (_, i) => ({ lat: -25.2 + i * 0.0003, lon: 15.1 + i * 0.0003 }));
const calcule: Affichage = { titre: "Vers Sossusvlei", mode: "vol-oiseau", source: "Ligne droite à vol d'oiseau", points, resume, nomPropose: "Vers Sossusvlei" };

describe("ResumeItineraire", () => {
  it("donne les mesures en boîtes, le mode hors piste en clair et la source", () => {
    render(<ResumeItineraire affichage={calcule} surEffacer={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Vers Sossusvlei" })).toBeInTheDocument();
    expect(screen.getByText("À vol d'oiseau, hors piste")).toHaveClass("text-prudence-texte");
    const mesures = screen.getByLabelText("Mesures de l'itinéraire");
    expect(mesures).toHaveTextContent(/Distance22,5\skm/);
    expect(mesures).toHaveTextContent("Marche estimée4 h 36");
    expect(mesures).toHaveTextContent(/Montée\+323\sm/);
    expect(mesures).toHaveTextContent(/Descente−151\sm/);
    expect(screen.getByText(/Altitudes en partie indisponibles/)).toBeInTheDocument();
    expect(screen.getByText("Ligne droite à vol d'oiseau")).toBeInTheDocument();
  });

  it("signale en prudence un trajet en partie hors piste", () => {
    render(<ResumeItineraire affichage={{ ...calcule, mode: "mixte" }} surEffacer={vi.fn()} />);
    expect(screen.getByText("En partie à pied, en partie hors piste")).toHaveClass("text-prudence-texte");
  });

  it("enregistre au plus 200 points avec le nom proposé, puis le confirme", async () => {
    enregistrer.mockResolvedValue(undefined);
    render(<ResumeItineraire affichage={calcule} surEffacer={vi.fn()} />);
    expect(screen.getByLabelText("Nom du trajet")).toHaveValue("Vers Sossusvlei");
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer le trajet" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Trajet enregistré"));
    const donnees = enregistrer.mock.calls[0][0] as FormData;
    const envoyes = JSON.parse(String(donnees.get("points"))) as unknown[];
    expect(envoyes).toHaveLength(200);
    expect(envoyes[0]).toEqual(points[0]);
    expect(envoyes.at(-1)).toEqual(points.at(-1));
  });

  it("n'offre pas d'enregistrer un trajet déjà enregistré, et efface sur demande", () => {
    const surEffacer = vi.fn();
    render(<ResumeItineraire affichage={{ ...calcule, mode: "pied", nomPropose: null, resume: { ...resume, altitudesIncompletes: false } }} surEffacer={surEffacer} />);
    expect(screen.getByText("À pied par sentier")).toHaveClass("text-encre-2");
    expect(screen.queryByRole("button", { name: "Enregistrer le trajet" })).toBeNull();
    expect(screen.queryByText(/Altitudes en partie/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Effacer l'itinéraire" }));
    expect(surEffacer).toHaveBeenCalled();
  });
});
