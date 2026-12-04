import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { creerEtape } from "@/lib/domain/etapes";
import type { Affichage } from "./etapes";
import { ResumeItineraire } from "./resume-itineraire";

const enregistrer = vi.hoisted(() => vi.fn());
vi.mock("../trajet/actions", () => ({ enregistrer }));

const resume = { distanceM: 22_500, deniveleMonteeM: 323.2, deniveleDescenteM: 151, dureeH: 4.6, altitudesIncompletes: true };
/** 450 points : plus que les 200 acceptés à l'enregistrement. */
const points = Array.from({ length: 450 }, (_, i) => ({ lat: -25.2 + i * 0.0003, lon: 15.1 + i * 0.0003 }));
const calcule: Affichage = {
  titre: "Vers Sossusvlei",
  mode: "vol-oiseau",
  source: "Ligne droite à vol d'oiseau",
  points,
  resume,
  nomPropose: "Vers Sossusvlei",
  etapes: [],
  troncons: [],
  manoeuvres: [],
  nomArrivee: "Sossusvlei",
};
const puits = creerEtape({ lat: -25.1, lon: 15.2, nom: "Puits" });
const troncon = { distanceM: 4200, dureeH: 1.08, deniveleMonteeM: 40, deniveleDescenteM: 10, altitudesIncompletes: false };

describe("ResumeItineraire", () => {
  it("donne les mesures en boîtes, le mode hors piste en clair et la source", () => {
    render(<ResumeItineraire affichage={calcule} surEffacer={vi.fn()} surDemarrer={vi.fn()} />);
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
    render(<ResumeItineraire affichage={{ ...calcule, mode: "mixte" }} surEffacer={vi.fn()} surDemarrer={vi.fn()} />);
    expect(screen.getByText("En partie à pied, en partie hors piste")).toHaveClass("text-prudence-texte");
  });

  it("enregistre au plus 200 points avec le nom proposé, puis le confirme", async () => {
    enregistrer.mockResolvedValue(undefined);
    render(<ResumeItineraire affichage={calcule} surEffacer={vi.fn()} surDemarrer={vi.fn()} />);
    expect(screen.getByLabelText("Nom du trajet")).toHaveValue("Vers Sossusvlei");
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer le trajet" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Trajet enregistré"));
    const donnees = enregistrer.mock.calls[0][0] as FormData;
    const envoyes = JSON.parse(String(donnees.get("points"))) as unknown[];
    expect(envoyes).toHaveLength(200);
    expect(envoyes[0]).toEqual(points[0]);
    expect(envoyes.at(-1)).toEqual(points.at(-1));
  });

  it("enregistre les étapes avec le trajet, au format brut des étapes", async () => {
    enregistrer.mockResolvedValue(undefined);
    if (!puits.ok) throw new Error("étape de test invalide");
    render(<ResumeItineraire affichage={{ ...calcule, etapes: [puits.etape] }} surEffacer={vi.fn()} surDemarrer={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer le trajet" }));
    await waitFor(() => expect(enregistrer).toHaveBeenCalled());
    expect((enregistrer.mock.lastCall?.[0] as FormData).get("etapes")).toBe("-25.100000,15.200000,Puits");
  });

  it("propose de démarrer la navigation, en bouton neutre et large", () => {
    const surDemarrer = vi.fn();
    render(<ResumeItineraire affichage={calcule} surEffacer={vi.fn()} surDemarrer={surDemarrer} />);
    const bouton = screen.getByRole("button", { name: "Démarrer la navigation" });
    expect(bouton).toHaveClass("bg-encre", "min-h-12", "w-full");
    expect(bouton.className).not.toMatch(/accent/);
    fireEvent.click(bouton);
    expect(surDemarrer).toHaveBeenCalledTimes(1);
  });

  it("détaille chaque tronçon de A à B par les étapes, hors piste signalé", () => {
    const troncons = [
      { ...troncon, mode: "pied" as const },
      { ...troncon, mode: "vol-oiseau" as const, distanceM: 1500, dureeH: 0.5 },
    ];
    render(<ResumeItineraire affichage={{ ...calcule, troncons }} surEffacer={vi.fn()} surDemarrer={vi.fn()} />);
    const lignes = screen.getAllByRole("listitem");
    expect(lignes.map((l) => l.textContent?.replaceAll("\u00A0", " "))).toEqual(["A → 14,2 km · 1 h 05", "1 → B1,5 km · 30 min · hors piste"]);
    expect(lignes[1].lastElementChild).toHaveClass("text-prudence-texte");
  });

  it("ne détaille pas un itinéraire d'un seul tronçon", () => {
    render(<ResumeItineraire affichage={{ ...calcule, troncons: [{ ...troncon, mode: "pied" }] }} surEffacer={vi.fn()} surDemarrer={vi.fn()} />);
    expect(screen.queryByRole("list", { name: "Tronçons" })).toBeNull();
  });

  it("n'offre pas d'enregistrer un trajet déjà enregistré, et efface sur demande", () => {
    const surEffacer = vi.fn();
    render(<ResumeItineraire affichage={{ ...calcule, mode: "pied", nomPropose: null, resume: { ...resume, altitudesIncompletes: false } }} surEffacer={surEffacer} surDemarrer={vi.fn()} />);
    expect(screen.getByText("À pied par sentier")).toHaveClass("text-encre-2");
    expect(screen.queryByRole("button", { name: "Enregistrer le trajet" })).toBeNull();
    expect(screen.queryByText(/Altitudes en partie/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Effacer l'itinéraire" }));
    expect(surEffacer).toHaveBeenCalled();
  });
});
