import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ProprietesCarte } from "@/components/carte/types";
import { formaterHorodatage } from "@/lib/domain/qg";
import { CarteQg, oublierWebgl, webglDisponible } from "./carte-qg";

const rendus: ProprietesCarte[] = [];
vi.mock("@/components/carte/carte", () => ({
  Carte: (p: ProprietesCarte) => {
    rendus.push(p);
    return <p>carte maplibre</p>;
  },
}));
vi.mock("@/components/accueil/apercu-trajet", () => ({
  ApercuTrajet: ({ points }: { points: unknown[] }) => <p>aperçu statique de {points.length} points</p>,
}));

const POSITION = { lat: -24.7, lon: 15.3, precisionM: 12.4, mesureeLe: "2026-12-04T00:58:00.000Z" };
const TRACE = [
  { lat: -24.71, lon: 15.31, mesureeLe: "2026-12-04T00:30:00.000Z" },
  { lat: -24.7, lon: 15.3, mesureeLe: "2026-12-04T00:58:00.000Z" },
];
const TRAJET = { id: 3, nom: "Vers la dune 45", creeLe: "2026-12-03T18:00:00.000Z", points: [{ lat: -24.7, lon: 15.3 }, { lat: -24.8, lon: 15.4 }] };

function webgl(disponible: boolean) {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation((() => (disponible ? {} : null)) as never);
}

describe("carte du QG", () => {
  beforeEach(() => {
    rendus.length = 0;
    oublierWebgl();
  });
  afterEach(() => vi.restoreAllMocks());

  it("détecte WebGL sans planter", () => {
    webgl(true);
    expect(webglDisponible()).toBe(true);
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => {
      throw new Error("bloqué");
    });
    expect(webglDisponible()).toBe(false);
  });

  it("montre la position, sa précision, la trace et le dernier trajet planifié", () => {
    webgl(true);
    render(<CarteQg position={POSITION} trace={TRACE} trajet={TRAJET} />);
    expect(screen.getByText("carte maplibre")).toBeInTheDocument();
    expect(screen.getByText(/Position du/)).toHaveTextContent(`Position du ${formaterHorodatage(POSITION.mesureeLe)}, ± 12 m`);
    expect(screen.getByText(/Tirets gris/)).toBeInTheDocument();
    expect(screen.getByText(/« Vers la dune 45 »/)).toHaveTextContent("pas forcément en cours");
    const p = rendus.at(-1) as ProprietesCarte;
    expect(p.position).toEqual({ lat: -24.7, lon: 15.3 });
    expect(p.precisionM).toBeCloseTo(12.4);
    expect(p.traces).toEqual([{ id: "trace", points: [{ lat: -24.71, lon: 15.31 }, { lat: -24.7, lon: 15.3 }] }]);
    expect(p.itineraire).toEqual(TRAJET.points);
    expect(p.cadrer).toHaveLength(3);
    expect(p.controles).toBe("mobiles");
  });

  it("garde les mêmes tracés tant qu'aucune nouvelle position n'arrive", () => {
    webgl(true);
    const { rerender } = render(<CarteQg position={POSITION} trace={TRACE} trajet={null} />);
    const premier = rendus.at(-1) as ProprietesCarte;
    rerender(<CarteQg position={{ ...POSITION }} trace={TRACE.map((t) => ({ ...t }))} trajet={null} />);
    expect((rendus.at(-1) as ProprietesCarte).traces).toBe(premier.traces);
    expect((rendus.at(-1) as ProprietesCarte).cadrer).toBe(premier.cadrer);
    const nouvelle = { lat: -24.69, lon: 15.29, mesureeLe: "2026-12-04T01:01:00.000Z" };
    rerender(<CarteQg position={{ ...POSITION, ...nouvelle }} trace={[...TRACE, nouvelle]} trajet={null} />);
    expect((rendus.at(-1) as ProprietesCarte).traces).not.toBe(premier.traces);
  });

  it("se rabat sur un aperçu statique sans WebGL", () => {
    webgl(false);
    render(<CarteQg position={{ ...POSITION, precisionM: null }} trace={[]} trajet={null} />);
    expect(screen.getByText("aperçu statique de 1 points")).toBeInTheDocument();
    expect(screen.getByText(/Position du/)).not.toHaveTextContent("±");
  });

  it("cadre le trajet planifié quand aucune position n'est reçue", () => {
    webgl(true);
    render(<CarteQg position={null} trace={[]} trajet={TRAJET} />);
    expect(screen.getByText("Aucune position reçue du téléphone.")).toBeInTheDocument();
    expect((rendus.at(-1) as ProprietesCarte).cadrer).toEqual(TRAJET.points);
  });

  it("n'affiche pas de carte vide quand rien n'est connu", () => {
    webgl(true);
    render(<CarteQg position={null} trace={[]} trajet={null} />);
    expect(screen.queryByText("carte maplibre")).not.toBeInTheDocument();
    expect(screen.getByText("Aucune position reçue du téléphone.")).toBeInTheDocument();
  });
});
