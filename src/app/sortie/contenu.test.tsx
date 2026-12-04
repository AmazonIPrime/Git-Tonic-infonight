import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { listerEquipements } from "@/lib/data/sortie";
import { ContenuSortie } from "./contenu";

vi.mock("@/defis/data-detective/controle-paquetage", () => ({ ControlePaquetage: () => <p>Contrôle des doublons</p> }));
vi.mock("@/defis/ux/tirage-verifications", () => ({ TirageVerifications: () => <p>Tirage de vérification</p> }));
vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("@/lib/data/sortie", () => ({ listerEquipements: vi.fn() }));
vi.mock("./actions", () => ({ ajouter: vi.fn(), supprimer: vi.fn() }));

async function afficher(params: Record<string, string>) {
  render(await ContenuSortie({ searchParams: Promise.resolve(params) }));
}

describe("contenu de la page sortie", () => {
  beforeEach(() => {
    vi.mocked(listerEquipements).mockReturnValue([]);
  });

  it("demande la durée et signale un paquetage vide", async () => {
    await afficher({ erreur: "saisie" });
    expect(screen.getByText("Aucun équipement saisi.")).toBeInTheDocument();
    expect(screen.getByText(/Indique la durée/)).toBeInTheDocument();
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });

  it("affiche des libellés accentués en gardant les valeurs enregistrées", async () => {
    vi.mocked(listerEquipements).mockReturnValue([
      { id: 1, nom: "Trousse", categorie: "securite", quantite: 1, operationnel: true, batterie: null, autonomie: null },
    ]);
    await afficher({ heures: "2", difficulte: "moderee" });
    expect(screen.getByText(/difficulté modérée/)).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "modérée" })).toHaveValue("moderee");
    expect(screen.getByRole("option", { name: "sécurité" })).toHaveValue("securite");
    expect(screen.getByText(/Trousse \(sécurité\)/)).toBeInTheDocument();
  });

  it("affiche le verdict et l'équipement saisi", async () => {
    vi.mocked(listerEquipements).mockReturnValue([
      { id: 1, nom: "Radio", categorie: "communication", quantite: 1, operationnel: false, batterie: 50, autonomie: 10 },
    ]);
    await afficher({ heures: "2", difficulte: "facile" });
    expect(screen.getByText("PAS PRÊT")).toBeInTheDocument();
    expect(screen.getByText("Contrôle des doublons")).toBeInTheDocument();
    expect(screen.getByText("Tirage de vérification")).toBeInTheDocument();
    expect(screen.getByText("Radio : non opérationnel.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retirer Radio" })).toBeInTheDocument();
  });
});
