import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Boussole } from "./boussole";
import { CommandesImmersives } from "./commandes-immersives";

/** Rotation (degrés) de la rose, lue sur son SVG. */
const rotation = () => {
  const svg = screen.getByRole("button").querySelector("svg") as SVGElement;
  return Number(/rotate\((-?[\d.]+)deg\)/.exec(svg.style.transform)?.[1]);
};

describe("Boussole", () => {
  it("tourne à l'inverse du cap de la carte : le nord reste montré où il est à l'écran", () => {
    const { rerender } = render(<Boussole capCarte={90} nordEnHaut={false} surBasculer={vi.fn()} />);
    // Carte tournée vers l'est : le nord est à gauche (-90°).
    expect(rotation()).toBe(-90);
    expect(screen.getByRole("button", { name: "Boussole : Cap 90° est. Mettre le nord en haut" })).toHaveAttribute("aria-pressed", "false");
    rerender(<Boussole capCarte={180} nordEnHaut={false} surBasculer={vi.fn()} />);
    expect(rotation()).toBe(-180);
  });

  it("prend le plus court chemin au passage du nord (350° puis 10° : 20° de rotation, pas 340°)", () => {
    const { rerender } = render(<Boussole capCarte={350} nordEnHaut={false} surBasculer={vi.fn()} />);
    expect(rotation()).toBe(-350);
    rerender(<Boussole capCarte={10} nordEnHaut={false} surBasculer={vi.fn()} />);
    expect(rotation()).toBeCloseTo(-370, 5);
  });

  it("reste droite, nord en haut, quand la carte est tenue au nord ou que le cap est inconnu", () => {
    const { rerender } = render(<Boussole capCarte={0} nordEnHaut surBasculer={vi.fn()} />);
    expect(rotation()).toBe(0);
    expect(screen.getByRole("button", { name: "Boussole : Nord en haut. Reprendre le sens de la marche" })).toHaveAttribute("aria-pressed", "true");
    rerender(<Boussole capCarte={null} nordEnHaut={false} surBasculer={vi.fn()} />);
    expect(rotation()).toBe(0);
    expect(screen.getByRole("button", { name: "Boussole : Cap inconnu. Mettre le nord en haut" })).toBeInTheDocument();
  });

  it("bascule au toucher", () => {
    const surBasculer = vi.fn();
    render(<Boussole capCarte={45} nordEnHaut={false} surBasculer={surBasculer} />);
    fireEvent.click(screen.getByRole("button"));
    expect(surBasculer).toHaveBeenCalledTimes(1);
  });
});

describe("CommandesImmersives", () => {
  it("propose « Recentrer » seulement quand le suivi est coupé, la boussole toujours", () => {
    const surRecentrer = vi.fn();
    const { rerender } = render(<CommandesImmersives capCarte={30} nordEnHaut={false} surBasculerNord={vi.fn()} suivre surRecentrer={surRecentrer} />);
    expect(screen.queryByRole("button", { name: "Recentrer" })).toBeNull();
    expect(screen.getByRole("button", { name: /^Boussole/ })).toBeInTheDocument();
    rerender(<CommandesImmersives capCarte={30} nordEnHaut={false} surBasculerNord={vi.fn()} suivre={false} surRecentrer={surRecentrer} />);
    fireEvent.click(screen.getByRole("button", { name: "Recentrer" }));
    expect(surRecentrer).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: /^Boussole/ })).toBeInTheDocument();
  });
});
