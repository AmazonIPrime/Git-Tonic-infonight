import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import type { ProprietesCarte } from "@/components/carte/carte";
import { CarteAccueil, Raccourcis } from "./carte-accueil";

let recues: ProprietesCarte | null = null;
vi.mock("@/components/carte/carte", () => ({
  Carte: (p: ProprietesCarte & { panneau?: ReactNode }) => {
    recues = p;
    return <div>{p.panneau}</div>;
  },
}));
const gps = { position: null as { lat: number; lon: number } | null, erreur: null as string | null, enCours: false, localiser: vi.fn() };
vi.mock("@/components/carte/position", () => ({ usePosition: () => gps }));

describe("carte d'accueil", () => {
  it("affiche la carte plein écran avec la météo, les lieux, les tracés et la localisation", () => {
    gps.position = { lat: -24.7, lon: 15.3 };
    render(<CarteAccueil lieux={[]} traces={[{ id: 1, points: [] }]} />);
    expect(recues).toMatchObject({ classeConteneur: "relative h-full w-full", meteo: true, position: gps.position, centrerSur: gps.position, titrePanneau: "Autour de moi" });
    expect(recues?.traces).toHaveLength(1);
    recues?.surLocaliser?.();
    expect(gps.localiser).toHaveBeenCalled();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("signale une erreur de GPS en prudence", () => {
    gps.erreur = "Localisation refusée : autorise-la dans le navigateur.";
    render(<CarteAccueil lieux={[]} traces={[]} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Localisation refusée");
    gps.erreur = null;
  });
});

describe("raccourcis", () => {
  it("mène à chaque chantier", () => {
    render(<Raccourcis />);
    const liens = screen.getAllByRole("link").map((l) => l.getAttribute("href"));
    expect(liens).toEqual(["/cockpit", "/sante", "/protocoles", "/sortie", "/trajet", "/qg"]);
  });
});
