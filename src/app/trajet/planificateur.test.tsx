import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ProprietesCarte } from "@/components/carte/types";
import { Planificateur } from "./planificateur";

vi.mock("./actions", () => ({ enregistrer: vi.fn(), ajouterUnLieu: vi.fn() }));
// La vraie carte est testée à part : ici un double qui expose le clic, le bouton de position et le panneau.
let clic: ProprietesCarte["surClic"];
vi.mock("@/components/carte/carte", () => ({
  Carte: (p: ProprietesCarte) => {
    clic = p.surClic;
    return (
      <div data-testid="carte" data-meteo={String(p.meteo)}>
        <button type="button" onClick={p.surLocaliser}>
          Me localiser
        </button>
        {p.panneau}
      </div>
    );
  },
}));

const toucher = (lat: number, lon: number) => clic?.({ lat, lon });

describe("Planificateur", () => {
  beforeEach(() => {
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: { getCurrentPosition: (ok: PositionCallback) => ok({ coords: { latitude: -24.7, longitude: 15.3, accuracy: 9 }, timestamp: 0 } as GeolocationPosition) },
    });
  });

  it("localise l'explorateur et part de sa position réelle", () => {
    render(<Planificateur lieux={[]} traces={[]} />);
    expect(screen.getByTestId("carte")).toHaveAttribute("data-meteo", "true");
    expect(screen.queryByRole("button", { name: "Enregistrer le trajet" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Me localiser" }));
    expect(screen.getByText(/précision 9 m/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Partir de ma position" }));
    expect(screen.getByText(/1 point ·/)).toBeInTheDocument();
  });

  it("trace, retire et efface des points", () => {
    render(<Planificateur lieux={[]} traces={[]} />);
    act(() => toucher(0, 0));
    act(() => toucher(0.01, 0));
    expect(screen.getByText(/2 points · 1,1 km/)).toBeInTheDocument();
    const champ = document.querySelector<HTMLInputElement>('input[name="points"]');
    expect(JSON.parse(champ?.value ?? "[]")).toHaveLength(2);
    // Le bouton du kit vaut « button » par défaut : l'envoi du formulaire exige type="submit".
    expect(screen.getByRole("button", { name: "Enregistrer le trajet" })).toHaveAttribute("type", "submit");
    expect(screen.getByLabelText("Nom du trajet")).toBeRequired();
    fireEvent.click(screen.getByRole("button", { name: "Retirer le dernier point" }));
    expect(screen.getByText(/1 point ·/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Tout effacer" }));
    expect(screen.getByText(/0 point ·/)).toBeInTheDocument();
  });

  it("pose un lieu à l'endroit touché en mode lieu", () => {
    render(<Planificateur lieux={[]} traces={[]} />);
    fireEvent.click(screen.getByRole("button", { name: "Poser un lieu" }));
    act(() => toucher(-24.70001, 15.3));
    expect(screen.getByText("Lieu en -24.70001, 15.30000")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Enregistrer le lieu" })).toHaveAttribute("type", "submit");
    expect(screen.getByRole("button", { name: "Poser un lieu" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByLabelText("Type")).toHaveValue("camp");
  });
});
