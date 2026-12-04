import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { creerEtape, type Etape } from "@/lib/domain/etapes";
import { BlocEtapes, PanneauEtapeEnRoute, type ProprietesBlocEtapes } from "./bloc-etapes";

const camp = { id: 1, nom: "Camp de base", type: "camp" as const, lat: -24.69, lon: 15.29 };

function etape(lat: number, lon: number, nom: string): Etape {
  const r = creerEtape({ lat, lon, nom });
  if (!r.ok) throw new Error("étape de test invalide");
  return r.etape;
}

function bloc(p: Partial<ProprietesBlocEtapes> = {}) {
  const proprietes: ProprietesBlocEtapes = {
    etapes: [],
    surEtapes: vi.fn(),
    surAjouter: vi.fn(),
    erreur: null,
    lieux: [camp],
    position: null,
    surChoisirSurCarte: vi.fn(),
    ...p,
  };
  render(<BlocEtapes {...proprietes} />);
  return proprietes;
}

describe("BlocEtapes", () => {
  it("liste les étapes numérotées et les réordonne", () => {
    const puits = etape(-24.75, 15.35, "Puits");
    const col = etape(-24.78, 15.38, "Col");
    const p = bloc({ etapes: [puits, col] });
    expect(screen.getByText("Puits")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Descendre l'étape 1 : Puits" }));
    expect(p.surEtapes).toHaveBeenCalledWith([col, puits]);
  });

  it("ajoute une étape depuis un lieu enregistré, par le champ « Étape »", () => {
    const p = bloc();
    expect(screen.queryByRole("list")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Ajouter une étape" }));
    fireEvent.click(screen.getByRole("button", { name: /Lieu enregistré/ }));
    const champ = screen.getByLabelText("Étape");
    fireEvent.focus(champ);
    fireEvent.click(screen.getByRole("button", { name: /Camp de base/ }));
    expect(p.surAjouter).toHaveBeenCalledWith({ nom: "Camp de base", point: { lat: -24.69, lon: 15.29 }, genre: "lieu" });
    expect(screen.queryByLabelText("Étape")).toBeNull();
  });

  it("passe au choix sur la carte, depuis le bouton comme depuis le champ", () => {
    const p = bloc({ lieux: [] });
    fireEvent.click(screen.getByRole("button", { name: "Ajouter une étape" }));
    expect(screen.queryByRole("button", { name: /Lieu enregistré/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Choisir sur la carte/ }));
    expect(p.surChoisirSurCarte).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Ajouter une étape" }));
    fireEvent.click(screen.getByRole("button", { name: /Rechercher une adresse/ }));
    fireEvent.focus(screen.getByLabelText("Étape"));
    fireEvent.click(screen.getByRole("button", { name: /Choisir sur la carte/ }));
    expect(p.surChoisirSurCarte).toHaveBeenCalledTimes(2);
    expect(screen.queryByLabelText("Étape")).toBeNull();
  });

  it("rend le focus à « Ajouter une étape » quand la dernière étape est retirée", () => {
    const puits = etape(-24.75, 15.35, "Puits");
    const p = bloc({ etapes: [puits] });
    fireEvent.click(screen.getByRole("button", { name: "Retirer l'étape 1 : Puits" }));
    expect(p.surEtapes).toHaveBeenCalledWith([]);
    expect(screen.getByRole("button", { name: "Ajouter une étape" })).toHaveFocus();
  });

  it("dit pourquoi un ajout est refusé", () => {
    bloc({ erreur: "Une étape existe déjà à cet endroit." });
    expect(screen.getByText("Une étape existe déjà à cet endroit.")).toBeInTheDocument();
  });
});

describe("PanneauEtapeEnRoute", () => {
  it("propose les lieux enregistrés et la carte, et revient à la navigation", () => {
    const surAjouter = vi.fn();
    const surFermer = vi.fn();
    render(<PanneauEtapeEnRoute lieux={[camp]} position={null} surAjouter={surAjouter} surChoisirSurCarte={vi.fn()} surFermer={surFermer} />);
    expect(screen.getByRole("region", { name: "Ajouter une étape" })).toBeInTheDocument();
    fireEvent.focus(screen.getByLabelText("Étape"));
    fireEvent.click(screen.getByRole("button", { name: /Camp de base/ }));
    expect(surAjouter).toHaveBeenCalledWith(expect.objectContaining({ nom: "Camp de base" }));
    fireEvent.click(screen.getByRole("button", { name: "Revenir à la navigation" }));
    expect(surFermer).toHaveBeenCalled();
  });
});
