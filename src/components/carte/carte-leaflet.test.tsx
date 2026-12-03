import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import CarteLeaflet from "./carte-leaflet";

describe("CarteLeaflet", () => {
  it("affiche l'attribution OpenStreetMap, les lieux et la position", () => {
    const { container } = render(
      <CarteLeaflet
        position={{ lat: -24.7, lon: 15.3 }}
        points={[{ lat: -24.7, lon: 15.3 }, { lat: -24.71, lon: 15.31 }]}
        lieux={[{ id: 1, nom: "Camp de base", type: "camp", lat: -24.69, lon: 15.29 }]}
        traces={[{ id: 9, points: [{ lat: -24.6, lon: 15.2 }, { lat: -24.61, lon: 15.21 }] }]}
        centrerSur={{ lat: -24.7, lon: 15.3 }}
        surClic={vi.fn()}
      />,
    );
    expect(screen.getByText(/contributeurs OpenStreetMap/)).toBeInTheDocument();
    expect(screen.getByText("Camp de base")).toBeInTheDocument();
    // 2 tracés (trajet en cours + trace enregistrée) et 4 cercles (2 points, 1 lieu, 1 position).
    expect(container.querySelectorAll("path.leaflet-interactive")).toHaveLength(6);
  });
});
