import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listerConstantes, obtenirConditions, type ConditionsRecues } from "@/lib/data/sante";
import { alertesRobotsActives, dernierEtatQrX16, historiqueRobots } from "@/lib/data/sante-robots";
import { ContenuSante } from "./contenu";

vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("@/lib/data/sante", () => ({ listerConstantes: vi.fn(), obtenirConditions: vi.fn() }));
vi.mock("@/lib/data/sante-robots", () => ({
  alertesRobotsActives: vi.fn(() => []),
  dernierEtatQrX16: vi.fn(() => null),
  historiqueRobots: vi.fn(() => []),
}));
vi.mock("./actions", () => ({ enregistrer: vi.fn(), signaler: vi.fn(), traiter: vi.fn() }));

const jour = { temperatureMin: 18, temperatureMax: 43, humiditeMin: 10, humiditeMax: 40, ventMax: 30 };
const meteo: ConditionsRecues = {
  position: { lat: -24.7, lon: 15.4 },
  positionDemandee: null,
  recu: "2026-12-03T10:00:00.000Z",
  enDirect: true,
  conditions: { decalageSecondes: 7200, jours: [{ date: "2026-12-02", ...jour }, { date: "2026-12-03", ...jour }] },
};
const saisie = { id: 1, saisie: "2026-12-03T11:00:00.000Z", frequenceCardiaque: 125, eauLitres: 1, symptomes: ["crampes" as const] };

async function afficher(params: Record<string, string> = {}) {
  render(await ContenuSante({ searchParams: Promise.resolve(params) }));
}

describe("contenu de la page santé", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-03T12:00:00Z"));
    vi.mocked(listerConstantes).mockReturnValue([]);
    vi.mocked(obtenirConditions).mockResolvedValue(null);
  });
  afterEach(() => vi.useRealTimers());

  it("envoie vers le cockpit sans position et liste les données manquantes", async () => {
    await afficher();
    expect(obtenirConditions).toHaveBeenCalledWith(null);
    expect(screen.getByRole("link", { name: "Cockpit" })).toHaveAttribute("href", "/cockpit");
    expect(screen.getByText("Risque non évaluable : météo indisponible, saisis tes constantes")).toBeInTheDocument();
    expect(screen.queryByText(/Départ possible/)).not.toBeInTheDocument();
    expect(screen.getByText(/Météo du jour/)).toBeInTheDocument();
    expect(screen.getByText("Aucune constante saisie.")).toBeInTheDocument();
    expect(document.querySelector('input[name="lat"]')).toBeNull();
  });

  it("signale une météo injoignable et une saisie refusée", async () => {
    await afficher({ lat: "-24.7", lon: "15.4", erreur: "saisie" });
    expect(obtenirConditions).toHaveBeenCalledWith({ lat: -24.7, lon: 15.4 });
    const alertes = screen.getAllByRole("alert").map((a) => a.textContent);
    expect(alertes).toEqual([expect.stringMatching(/aucun relevé/), expect.stringMatching(/Saisie invalide/)]);
    expect(document.querySelector('input[name="lat"]')).toHaveValue("-24.7");
    expect(document.querySelector('input[name="lon"]')).toHaveValue("15.4");
  });

  it("demande de reporter le départ et expose la règle", async () => {
    vi.mocked(obtenirConditions).mockResolvedValue(meteo);
    vi.mocked(listerConstantes).mockReturnValue([saisie]);
    await afficher();
    expect(screen.getByText("Risque de coup de chaleur : CRITIQUE")).toBeInTheDocument();
    expect(screen.getByText("REPORTER LE DÉPART")).toBeInTheDocument();
    expect(screen.getByText(/Fréquence cardiaque : 125 bpm, 2 point/)).toBeInTheDocument();
    expect(screen.getByText("Aujourd'hui")).toBeInTheDocument();
    expect(screen.getByText(/2026-12-03 11:00 UTC : 125 bpm, 1 L d'eau, crampes/)).toBeInTheDocument();
    expect(screen.queryByText(/Données manquantes/)).not.toBeInTheDocument();
  });

  it("affiche le dernier relevé réel avec son heure quand la source tombe", async () => {
    vi.mocked(obtenirConditions).mockResolvedValue({ ...meteo, enDirect: false, positionDemandee: { lat: -22.6, lon: 14.5 } });
    vi.mocked(listerConstantes).mockReturnValue([{ ...saisie, symptomes: [] }]);
    await afficher();
    expect(screen.getByRole("alert")).toHaveTextContent("dernier relevé reçu le 2026-12-03 10:00 UTC");
    expect(screen.getByText("Météo d'un relevé antérieur (2026-12-03 10:00 UTC, position -24.7, 15.4).")).toBeInTheDocument();
    expect(screen.getByText(/1 L d'eau$/)).toBeInTheDocument();
  });

  it("affiche les alertes des robots à l'heure de la page et le refus d'un signalement", async () => {
    const alerte = { id: 1, robot: "QrX16" as const, signale: "2026-12-03T11:30:00.000Z", titre: "QrX16 : panne", gravite: "haute" as const, rouge: true, ancienne: false };
    vi.mocked(alertesRobotsActives).mockReturnValueOnce([alerte]);
    await afficher({ erreur: "robot" });
    expect(alertesRobotsActives).toHaveBeenCalledWith(new Date("2026-12-03T12:00:00Z"));
    expect(dernierEtatQrX16).toHaveBeenCalled();
    expect(historiqueRobots).toHaveBeenCalled();
    expect(screen.getByText("DANGER : QrX16 : panne")).toBeInTheDocument();
    expect(screen.getByText(/Signalement refusé/)).toBeInTheDocument();
    expect(screen.queryByText(/Saisie invalide/)).not.toBeInTheDocument();
  });
});
