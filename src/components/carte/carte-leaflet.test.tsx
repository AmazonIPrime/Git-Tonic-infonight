import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { pointMeteo } from "@/test/meteo-carte";
import CarteLeaflet from "./carte-leaflet";

describe("CarteLeaflet", () => {
  it("affiche l'attribution OpenStreetMap, les lieux et la position", () => {
    const { container } = render(
      <CarteLeaflet
        position={{ lat: -24.7, lon: 15.3 }}
        points={[{ lat: -24.7, lon: 15.3 }, { lat: -24.71, lon: 15.31 }]}
        lieux={[
          { id: 1, nom: "Camp de base", type: "camp", lat: -24.69, lon: 15.29 },
          { id: 2, nom: "Piste nord", type: "helisurface", lat: -24.65, lon: 15.25 },
        ]}
        traces={[{ id: 9, points: [{ lat: -24.6, lon: 15.2 }, { lat: -24.61, lon: 15.21 }] }]}
        centrerSur={{ lat: -24.7, lon: 15.3 }}
        surClic={vi.fn()}
      />,
    );
    expect(screen.getByText(/contributeurs OpenStreetMap/)).toBeInTheDocument();
    // Le type du lieu est écrit dans l'étiquette, pas seulement porté par la couleur.
    expect(screen.getByText("Camp de base").parentElement).toHaveTextContent("Camp · Camp de base");
    expect(screen.getByText("Piste nord").parentElement).toHaveTextContent("Hélisurface · Piste nord");
    // 2 tracés (trajet en cours + trace enregistrée) et 3 cercles (2 points, 1 position) ; les lieux sont des marqueurs à forme.
    expect(container.querySelectorAll("path.leaflet-interactive")).toHaveLength(5);
    const marqueurs = container.querySelectorAll(".leaflet-marker-icon");
    expect(marqueurs).toHaveLength(2);
    expect(marqueurs[1]).toHaveTextContent("H");
  });
});

describe("CarteLeaflet avec la météo", () => {
  afterEach(() => vi.unstubAllGlobals());

  const grille = {
    pas: 0.5,
    manquants: 0,
    enDirect: true,
    points: [pointMeteo(-24.75, 15.25, { temperature: 44, ressenti: 42 }), pointMeteo(-24.75, 15.75, { temperature: 22, ressenti: 21 })],
  };

  it("affiche les mailles réelles, les points chauds et le détail de la maille touchée", async () => {
    const appel = vi.fn().mockResolvedValue(Response.json(grille));
    vi.stubGlobal("fetch", appel);
    const { container } = render(<CarteLeaflet meteo panneau={<p>Outils du trajet</p>} />);
    await waitFor(() => expect(screen.getByText("44°")).toBeInTheDocument());
    expect(String(appel.mock.calls[0][0])).toMatch(/^\/api\/meteo\/carte\?nord=/);
    // Une seule zone colorée : la maille à 22 °C reste normale.
    expect(container.querySelectorAll("path.leaflet-interactive")).toHaveLength(1);
    expect(screen.getByRole("alert")).toHaveTextContent("1 zone en danger de chaleur");
    expect(screen.getByText("Outils du trajet")).toBeInTheDocument();
    fireEvent.click(screen.getByText("44°"));
    expect(screen.getByLabelText("Détail de la maille")).toHaveTextContent("Température44 °C");
  });

  it("change de couche, de fond, zoome, passe en plein écran et replie le panneau", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(grille)));
    const localiser = vi.fn();
    const { container } = render(<CarteLeaflet meteo surLocaliser={localiser} />);
    await waitFor(() => expect(screen.getByText("44°")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Couches de la carte" }));
    fireEvent.click(screen.getByRole("button", { name: "Vent" }));
    // Deux étiquettes de vent sur la carte, plus la boîte « Vent max » du panneau.
    expect(screen.getAllByText("15 km/h")).toHaveLength(3);
    fireEvent.click(screen.getByRole("checkbox", { name: "Zones de chaleur" }));
    expect(container.querySelectorAll("path.leaflet-interactive")).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Satellite" }));
    expect(screen.getByText(/Esri/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Me localiser" }));
    expect(localiser).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Zoomer" }));
    fireEvent.click(screen.getByRole("button", { name: "Dézoomer" }));
    fireEvent.click(screen.getByRole("button", { name: "Plein écran" }));
    expect(screen.getByRole("button", { name: "Quitter le plein écran" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: /Réduire/ }));
    expect(screen.queryByLabelText("Légende des zones de chaleur")).toBeNull();
    expect(screen.getByRole("button", { name: /Ouvrir/ })).toHaveTextContent("Jusqu'à 44 °C · 1 point chaud");
  });
});
