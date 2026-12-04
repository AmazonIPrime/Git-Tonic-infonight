import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ProprietesCarte } from "@/components/carte/types";
import { EcranCarte, type ProprietesEcranCarte } from "./ecran";

/** La vraie carte (WebGL) ne tourne pas dans jsdom : une fausse carte garde ses dernières propriétés et rend la feuille. */
const carte = vi.hoisted(() => ({ props: null as ProprietesCarte | null }));
vi.mock("@/components/carte/carte", () => ({
  Carte: (p: ProprietesCarte) => {
    carte.props = p;
    return (
      <div data-testid="carte">
        <p>{p.titrePanneau}</p>
        <p>{p.resumePanneau}</p>
        {p.panneau}
      </div>
    );
  },
}));
const gps = vi.hoisted(() => ({
  etat: { position: null as { lat: number; lon: number } | null, precisionM: null as number | null, mesureeLe: null, erreur: null as string | null, enCours: false },
  relancer: vi.fn(),
}));
vi.mock("@/components/carte/position", () => ({ useSuiviPosition: () => ({ ...gps.etat, relancer: gps.relancer }) }));
vi.mock("next/navigation", () => ({ usePathname: () => "/carte" }));
vi.mock("../trajet/actions", () => ({ enregistrer: vi.fn() }));

const ici = { lat: -24.7, lon: 15.3 };
const sossus = { lat: -24.73, lon: 15.29 };
const resume = { distanceM: 12_400, deniveleMonteeM: 120, deniveleDescenteM: 80, dureeH: 3.17, altitudesIncompletes: false };
const reponse = { itineraire: { mode: "pied", points: [ici, sossus], source: "Itinéraire à pied OSRM" }, resume };

function ecran(p: Partial<ProprietesEcranCarte> = {}) {
  return render(<EcranCarte lieux={[]} traces={[]} trajet={null} trajetInconnu={false} chercher={false} vers={null} {...p} />);
}
const props = () => carte.props as ProprietesCarte;

beforeEach(() => {
  gps.etat = { position: ici, precisionM: 12, mesureeLe: null, erreur: null, enCours: false };
  carte.props = null;
});
afterEach(() => vi.unstubAllGlobals());

describe("EcranCarte", () => {
  it("ouvre une carte mobile qui suit le GPS, sous la barre de l'appli, avec « Où aller ? » en haut", () => {
    const { container } = ecran();
    expect(props()).toMatchObject({ meteo: true, controles: "mobiles", suivre: true, position: ici, precisionM: 12, titrePanneau: "Autour de moi" });
    expect(props().surClic).toBeUndefined();
    // La barre (nom « explorateur » et menu) reste au-dessus : la carte commence sous elle, sans en-tête concurrent.
    expect(container.firstElementChild).toHaveClass("top-(--hauteur-barre)");
    expect(screen.queryByRole("link", { name: "Retour à l'accueil" })).toBeNull();
    expect(screen.queryByRole("button", { name: /menu/i })).toBeNull();
    expect(screen.getByRole("button", { name: /Où aller/ })).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("region", { name: "Itinéraire" })).toBeNull();
    // Un glisser coupe le suivi ; le bouton de position le relance.
    act(() => props().surSuivi?.(false));
    expect(props().suivre).toBe(false);
  });

  it("dit pourquoi le GPS manque, sans rien inventer, et propose de relancer", () => {
    gps.etat = { position: null, precisionM: null, mesureeLe: null, erreur: "Localisation refusée : autorise-la dans le navigateur.", enCours: false };
    ecran();
    expect(screen.getByText("Localisation refusée : autorise-la dans le navigateur.")).toBeInTheDocument();
    expect(props().position).toBeNull();
    expect(props().surLocaliser).toBe(gps.relancer);
  });

  it("calcule un itinéraire depuis ma position, le trace, le cadre et le résume dans la feuille", async () => {
    const appel = vi.fn().mockResolvedValue(Response.json(reponse));
    vi.stubGlobal("fetch", appel);
    ecran({ vers: sossus });
    expect(screen.getByRole("region", { name: "Itinéraire" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Point indiqué/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Calculer l'itinéraire" }));
    await waitFor(() => expect(props().itineraire).toEqual([ici, sossus]));
    expect(String(appel.mock.calls[0][0])).toBe("/api/geo/itineraire?de=-24.7%2C15.3&a=-24.73%2C15.29");
    expect(props()).toMatchObject({ depart: ici, arrivee: sossus, cadrer: [ici, sossus], suivre: false, titrePanneau: "Itinéraire", ouvrirPanneau: 1 });
    expect(props().resumePanneau).toBe("12,4 km · 3 h 10 de marche · à pied par sentier");
    expect(screen.queryByRole("region", { name: "Itinéraire" })).toBeNull();
    // Ni le départ (GPS) ni l'arrivée (point indiqué) n'ont de nom de lieu : le trajet porte sa date.
    expect((screen.getByLabelText("Nom du trajet") as HTMLInputElement).value).toMatch(/^Trajet du \d{1,2} \p{L}+$/u);
    fireEvent.click(screen.getByRole("button", { name: "Effacer l'itinéraire" }));
    expect(props().itineraire).toBeUndefined();
    expect(screen.getByRole("button", { name: /Où aller/ })).toBeInTheDocument();
  });

  it.each([
    [new Response("", { status: 400 }), "Départ ou arrivée invalide."],
    [Response.json({ erreur: "x" }, { status: 502 }), "Itinéraire indisponible pour le moment. Réessaie dans un instant."],
  ])("affiche l'erreur du serveur sans tracé", async (r, message) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(r));
    ecran({ vers: sossus });
    fireEvent.click(screen.getByRole("button", { name: "Calculer l'itinéraire" }));
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(props().itineraire).toBeUndefined();
  });

  it("prévient quand le réseau manque", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("réseau")));
    ecran({ vers: sossus });
    fireEvent.click(screen.getByRole("button", { name: "Calculer l'itinéraire" }));
    expect(await screen.findByText("Pas de réseau : itinéraire impossible à calculer.")).toBeInTheDocument();
  });

  it("choisit l'arrivée puis le départ en touchant la carte, et peut annuler", () => {
    ecran({ chercher: true });
    fireEvent.focus(screen.getByLabelText("Arrivée"));
    fireEvent.click(screen.getByRole("button", { name: /Choisir sur la carte/ }));
    expect(screen.getByRole("status")).toHaveTextContent("Touche la carte pour placer l'arrivée.");
    act(() => props().surClic?.(sossus));
    expect(props().arrivee).toEqual(sossus);
    expect(screen.getByRole("region", { name: "Itinéraire" })).toBeInTheDocument();
    fireEvent.focus(screen.getByLabelText("Départ"));
    fireEvent.click(screen.getByRole("button", { name: /Choisir sur la carte/ }));
    expect(screen.getByRole("status")).toHaveTextContent("le départ");
    act(() => props().surClic?.(ici));
    expect(props().depart).toEqual(ici);
    fireEvent.focus(screen.getByLabelText("Départ"));
    fireEvent.click(screen.getByRole("button", { name: /Choisir sur la carte/ }));
    fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
    expect(props().surClic).toBeUndefined();
    fireEvent.click(screen.getByRole("button", { name: "Fermer la recherche" }));
    expect(screen.queryByRole("region", { name: "Itinéraire" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Point choisi/ }));
    expect(screen.getByRole("region", { name: "Itinéraire" })).toBeInTheDocument();
  });

  it("charge un trajet enregistré, le cadre, garde le suivi GPS et le retire des tracés gris", () => {
    const trajet = { id: 7, nom: "Dune 45", points: [ici, sossus], resume };
    ecran({ trajet, traces: [{ id: 7, points: [ici, sossus] }, { id: 8, points: [sossus, ici] }] });
    expect(props()).toMatchObject({ itineraire: [ici, sossus], cadrer: [ici, sossus], suivre: true, depart: ici, arrivee: sossus });
    expect(props().traces?.map((t) => t.id)).toEqual([8]);
    expect(screen.getByRole("heading", { name: "Dune 45" })).toBeInTheDocument();
    expect(screen.getByText("Trajet enregistré")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Enregistrer le trajet" })).toBeNull();
  });

  it("signale un trajet introuvable", () => {
    ecran({ trajetInconnu: true });
    expect(screen.getByText("Trajet introuvable : il a peut-être été supprimé.")).toBeInTheDocument();
  });
});
