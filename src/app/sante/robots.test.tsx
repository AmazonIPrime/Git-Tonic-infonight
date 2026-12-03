import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { alertesRobotsActives, dernierEtatQrX16, historiqueRobots } from "@/lib/data/sante-robots";
import type { AlerteRobot, SignalementRobotDate } from "@/lib/domain/sante-robots";
import { BlocRobots, ContenuRobots, type DonneesRobots } from "./robots";

vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("@/lib/data/sante-robots", () => ({ alertesRobotsActives: vi.fn(), dernierEtatQrX16: vi.fn(), historiqueRobots: vi.fn() }));
vi.mock("./actions", () => ({ signaler: vi.fn(), traiter: vi.fn() }));

const vide: DonneesRobots = { alertes: [], etatQrX16: null, historique: [] };
const serpent: AlerteRobot = {
  id: 7,
  robot: "CH2019",
  signale: "2026-12-03T08:00:00.000Z",
  titre: "CH2019 : serpent, nord-est, gravité haute",
  gravite: "haute",
  rouge: true,
  ancienne: true,
};
const batterie: AlerteRobot = { ...serpent, id: 8, robot: "QrX16", titre: "QrX16 : batterie faible", gravite: "moyenne", rouge: false, ancienne: false };
const enMarche: SignalementRobotDate = {
  id: 9,
  robot: "QrX16",
  etat: "operationnel",
  batterie: 80,
  remarque: "",
  signale: "2026-12-03T11:00:00.000Z",
  cloture: null,
  motif: null,
};

function afficher(donnees: Partial<DonneesRobots> = {}, erreur = false, position = { lat: -24.7, lon: 15.4 }) {
  render(<BlocRobots {...vide} {...donnees} erreur={erreur} position={position} />);
}

describe("bloc des robots", () => {
  it("démarre vide avec une invite et deux formulaires fermés", () => {
    afficher();
    expect(screen.getByRole("heading", { name: "Robots" })).toBeInTheDocument();
    expect(screen.getByText(/Aucune alerte robot\. Si CH2019 ou QrX16 affiche une alerte/)).toBeInTheDocument();
    expect(screen.getByText(/aucun état saisi/)).toBeInTheDocument();
    expect(screen.getByText("Aucune alerte traitée.")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    for (const details of document.querySelectorAll("details")) expect(details).not.toHaveAttribute("open");
    expect(screen.getByRole("radio", { name: "intrusion animal" })).toHaveAttribute("value", "intrusion_animal");
    expect(screen.getByRole("radio", { name: "retour au camp en cours" })).toHaveAttribute("value", "retour_camp");
    expect(screen.getByRole("button", { name: "Signaler" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Enregistrer l'état" })).toBeInTheDocument();
  });

  it("affiche les alertes actives en haut, en rouge pour un serpent, avec leur heure et un bouton Traité", () => {
    afficher({ alertes: [serpent, batterie] });
    const [rouge, normale] = within(screen.getByRole("list", { name: "Alertes actives" })).getAllByRole("listitem");
    expect(rouge).toHaveClass("border-red-700");
    expect(rouge).toHaveTextContent("DANGER : CH2019 : serpent, nord-est, gravité haute");
    expect(rouge).toHaveTextContent("Signalée le 2026-12-03 08:00 UTC");
    expect(rouge).toHaveTextContent("Ancienne, à vérifier");
    expect(rouge.querySelector('input[name="id"]')).toHaveValue("7");
    expect(rouge.querySelector('input[name="lat"]')).toHaveValue("-24.7");
    expect(within(rouge).getByRole("button", { name: "Traité" })).toBeInTheDocument();
    expect(normale).not.toHaveClass("border-red-700");
    expect(normale).not.toHaveTextContent(/DANGER|Ancienne/);
    expect(screen.queryByText(/Aucune alerte robot/)).not.toBeInTheDocument();
  });

  it("affiche le dernier état de QrX16 et l'historique", () => {
    const traite: SignalementRobotDate = {
      id: 3,
      robot: "CH2019",
      type: "autre",
      zone: "sud",
      gravite: "faible",
      remarque: "",
      signale: "2026-12-03T06:00:00.000Z",
      cloture: "2026-12-03T06:30:00.000Z",
      motif: "traite",
    };
    afficher({ etatQrX16: enMarche, historique: [traite] });
    expect(screen.getByText(/QrX16 : opérationnel, batterie 80 % \(saisi le 2026-12-03 11:00 UTC\)/)).toBeInTheDocument();
    expect(screen.getByText("2026-12-03 06:00 UTC : CH2019 : autre, sud, gravité faible, traité le 2026-12-03 06:30 UTC")).toBeInTheDocument();
  });

  it("explique un signalement refusé et rouvre les formulaires", () => {
    afficher({}, true);
    expect(screen.getByRole("alert")).toHaveTextContent("Signalement refusé");
    for (const details of document.querySelectorAll("details")) expect(details).toHaveAttribute("open");
  });

  it("lit les robots dans la base seule, à l'heure du rendu, avec la position et l'erreur de la page", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-03T12:00:00Z"));
    vi.mocked(alertesRobotsActives).mockReturnValue([batterie]);
    vi.mocked(dernierEtatQrX16).mockReturnValue(enMarche);
    vi.mocked(historiqueRobots).mockReturnValue([]);
    render(await ContenuRobots({ searchParams: Promise.resolve({ lat: "-24.7", lon: "15.4", erreur: "robot" }) }));
    vi.useRealTimers();
    expect(alertesRobotsActives).toHaveBeenCalledWith(new Date("2026-12-03T12:00:00Z"));
    expect(screen.getByText("QrX16 : batterie faible")).toBeInTheDocument();
    expect(screen.getByText(/QrX16 : opérationnel, batterie 80 %/)).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Signalement refusé");
    expect(document.querySelector('input[name="lon"]')).toHaveValue("15.4");
  });
});
