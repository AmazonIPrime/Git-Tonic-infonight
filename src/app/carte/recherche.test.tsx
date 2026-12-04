import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MA_POSITION } from "./etapes";
import { ChampEtape, PanneauRecherche, type ProprietesRecherche } from "./recherche";

afterEach(() => vi.unstubAllGlobals());

const sossus = { nom: "Sossusvlei", detail: "Hardap, Namibie", lat: -24.73, lon: 15.29 };
const camp = { id: 1, nom: "Camp de base", type: "camp" as const, lat: -24.7, lon: 15.3 };

function champ(surEtape = vi.fn(), surChoisirSurCarte = vi.fn()) {
  render(
    <ChampEtape
      libelle="Arrivée"
      etape={null}
      surEtape={surEtape}
      rapides={[{ etape: { nom: "Camp de base", point: { lat: -24.7, lon: 15.3 }, genre: "lieu" }, detail: "Lieu enregistré" }]}
      pres={{ lat: -24.7012, lon: 15.3011 }}
      surChoisirSurCarte={surChoisirSurCarte}
    />,
  );
  return screen.getByLabelText("Arrivée");
}

describe("ChampEtape", () => {
  it("propose les choix rapides et le choix sur la carte avant de taper", () => {
    const surEtape = vi.fn();
    const surCarte = vi.fn();
    const saisie = champ(surEtape, surCarte);
    expect(saisie).toHaveClass("text-base", "h-12");
    fireEvent.focus(saisie);
    fireEvent.click(screen.getByRole("button", { name: /Camp de base/ }));
    expect(surEtape).toHaveBeenCalledWith({ nom: "Camp de base", point: { lat: -24.7, lon: 15.3 }, genre: "lieu" });
    expect(screen.queryByRole("button", { name: /Camp de base/ })).toBeNull();
    fireEvent.focus(saisie);
    fireEvent.click(screen.getByRole("button", { name: /Choisir sur la carte/ }));
    expect(surCarte).toHaveBeenCalled();
  });

  it("cherche après 3 caractères et une courte attente, une seule fois, près de la position", async () => {
    const appel = vi.fn().mockResolvedValue(Response.json({ resultats: [sossus] }));
    vi.stubGlobal("fetch", appel);
    const surEtape = vi.fn();
    const saisie = champ(surEtape);
    fireEvent.focus(saisie);
    fireEvent.change(saisie, { target: { value: "So" } });
    fireEvent.change(saisie, { target: { value: "Sos" } });
    fireEvent.change(saisie, { target: { value: "Sossus" } });
    expect(screen.getByRole("status")).toHaveTextContent("Recherche…");
    const option = await screen.findByRole("button", { name: /Sossusvlei/ });
    expect(appel).toHaveBeenCalledTimes(1);
    expect(String(appel.mock.calls[0][0])).toBe("/api/geo/recherche?q=Sossus&lat=-24.70&lon=15.30");
    // La requête précédente est annulée quand on tape encore.
    expect((appel.mock.calls[0][1] as RequestInit).signal).toBeInstanceOf(AbortSignal);
    fireEvent.click(option);
    expect(surEtape).toHaveBeenCalledWith({ nom: "Sossusvlei", point: { lat: -24.73, lon: 15.29 }, genre: "adresse", detail: "Hardap, Namibie" });
  });

  it("dit quand rien n'est trouvé et quand la recherche est indisponible ; Échap annule la saisie", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(Response.json({ resultats: [] })).mockResolvedValueOnce(new Response("", { status: 502 })));
    const saisie = champ();
    fireEvent.focus(saisie);
    fireEvent.change(saisie, { target: { value: "zzzz" } });
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Aucun résultat."));
    fireEvent.change(saisie, { target: { value: "zzzzz" } });
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Recherche indisponible"));
    fireEvent.keyDown(saisie, { key: "Escape" });
    expect(saisie).toHaveValue("");
    expect(screen.queryByRole("status")).toBeNull();
  });
});

function panneau(p: Partial<ProprietesRecherche> = {}) {
  const proprietes: ProprietesRecherche = {
    depart: MA_POSITION,
    arrivee: null,
    surDepart: vi.fn(),
    surArrivee: vi.fn(),
    lieux: [camp],
    position: null,
    erreurGps: null,
    surChoisirSurCarte: vi.fn(),
    surCalculer: vi.fn(),
    calculEnCours: false,
    erreur: null,
    surFermer: vi.fn(),
    ...p,
  };
  render(<PanneauRecherche {...proprietes} />);
  return proprietes;
}

describe("PanneauRecherche", () => {
  it("met le curseur sur l'arrivée et attend une arrivée et un départ connus pour calculer", () => {
    panneau({ erreurGps: "Localisation refusée : autorise-la dans le navigateur." });
    expect(screen.getByLabelText("Arrivée")).toHaveFocus();
    expect(screen.getByRole("button", { name: "Calculer l'itinéraire" })).toBeDisabled();
    expect(screen.getByText("Position GPS inconnue : choisis un départ.")).toBeInTheDocument();
    fireEvent.focus(screen.getByLabelText("Départ"));
    expect(screen.getByRole("button", { name: /Ma position.*Localisation refusée/ })).toBeDisabled();
  });

  it("calcule, ferme, et passe au choix sur la carte", () => {
    const p = panneau({ position: { lat: -24.7, lon: 15.3 }, arrivee: { nom: "Sossusvlei", point: { lat: -24.73, lon: 15.29 }, genre: "adresse" } });
    fireEvent.click(screen.getByRole("button", { name: "Calculer l'itinéraire" }));
    expect(p.surCalculer).toHaveBeenCalled();
    fireEvent.focus(screen.getByLabelText("Départ"));
    fireEvent.click(screen.getByRole("button", { name: /Choisir sur la carte/ }));
    expect(p.surChoisirSurCarte).toHaveBeenCalledWith("depart");
    fireEvent.focus(screen.getByLabelText("Arrivée"));
    fireEvent.click(screen.getByRole("button", { name: /Choisir sur la carte/ }));
    expect(p.surChoisirSurCarte).toHaveBeenCalledWith("arrivee");
    fireEvent.keyDown(screen.getByRole("region", { name: "Itinéraire" }), { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Fermer la recherche" }));
    expect(p.surFermer).toHaveBeenCalledTimes(2);
  });

  it("montre le calcul en cours et l'erreur du serveur", () => {
    panneau({ position: { lat: -24.7, lon: 15.3 }, arrivee: { nom: "B", point: { lat: 0, lon: 0 }, genre: "carte" }, calculEnCours: true, erreur: "Itinéraire indisponible." });
    expect(screen.getByRole("button", { name: "Calcul…" })).toBeDisabled();
    expect(screen.getByText("Itinéraire indisponible.")).toBeInTheDocument();
  });
});
