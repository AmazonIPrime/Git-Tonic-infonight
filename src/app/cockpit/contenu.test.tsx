import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { obtenirMeteo, type Meteo } from "@/lib/data/cockpit";
import { ContenuCockpit } from "./contenu";

vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("@/lib/data/cockpit", () => ({ obtenirMeteo: vi.fn() }));
vi.mock("./bouton-position", () => ({ BoutonPosition: () => null }));

const heure = { heure: "2026-12-03T21:00", temperature: 20, vent: 5, code: 0 };
const meteo: Meteo = {
  position: { lat: 1, lon: 2 },
  recu: "2026-12-03T19:00:00Z",
  enDirect: true,
  releve: { actuel: { ...heure, humidite: 30 }, previsions: [heure] },
};

async function afficher(params: Record<string, string>) {
  render(await ContenuCockpit({ searchParams: Promise.resolve(params) }));
}

describe("contenu du cockpit", () => {
  it("demande la position", async () => {
    await afficher({});
    expect(screen.getByText(/Donne ta position/)).toBeInTheDocument();
  });

  it("affiche la météo reçue", async () => {
    vi.mocked(obtenirMeteo).mockResolvedValue(meteo);
    await afficher({ lat: "1", lon: "2" });
    expect(screen.getByText("20 °C")).toBeInTheDocument();
    expect(screen.getByText("Aucune alerte météo sur 12 h.")).toBeInTheDocument();
  });

  it("signale une donnée ancienne et ses alertes", async () => {
    vi.mocked(obtenirMeteo).mockResolvedValue({ ...meteo, enDirect: false, releve: { ...meteo.releve, actuel: { ...meteo.releve.actuel, temperature: 45 } } });
    await afficher({ lat: "1", lon: "2" });
    expect(screen.getByRole("alert")).toHaveTextContent("dernière donnée reçue");
    expect(screen.getByText(/Chaleur de 40/)).toBeInTheDocument();
  });

  it("prévient quand le relevé de secours vient d'un autre lieu", async () => {
    vi.mocked(obtenirMeteo).mockResolvedValue({ ...meteo, enDirect: false });
    await afficher({ lat: "5", lon: "2" });
    expect(screen.getByText(/ne décrivent pas ta position : le relevé a été pris à 445 km/)).toHaveAttribute("role", "alert");
  });

  it("ne parle pas d'autre lieu pour un relevé pris tout près", async () => {
    vi.mocked(obtenirMeteo).mockResolvedValue({ ...meteo, enDirect: false });
    await afficher({ lat: "1.001", lon: "2" });
    expect(screen.queryByText(/ne décrivent pas ta position/)).not.toBeInTheDocument();
  });

  it("dit quand aucune donnée n'existe", async () => {
    vi.mocked(obtenirMeteo).mockResolvedValue(null);
    await afficher({ lat: "1", lon: "2" });
    expect(screen.getByRole("alert")).toHaveTextContent("injoignable");
  });

  it("n'annonce pas 12 h de calme avec une donnée ancienne", async () => {
    vi.mocked(obtenirMeteo).mockResolvedValue({ ...meteo, enDirect: false });
    await afficher({ lat: "1", lon: "2" });
    expect(screen.getByText("Aucune alerte sur les 1 h de prévision encore valables.")).toBeInTheDocument();
    expect(screen.queryByText("Aucune alerte météo sur 12 h.")).not.toBeInTheDocument();
  });

  it("signale une prévision périmée", async () => {
    vi.mocked(obtenirMeteo).mockResolvedValue({ ...meteo, enDirect: false, releve: { ...meteo.releve, actuelPerime: true, previsions: [] } });
    await afficher({ lat: "1", lon: "2" });
    expect(screen.getByText(/aucun danger ne peut être exclu/)).toBeInTheDocument();
    expect(screen.getByText(/Mesure ancienne/)).toBeInTheDocument();
    expect(screen.getByText("Plus aucune prévision valable.")).toBeInTheDocument();
  });
});
