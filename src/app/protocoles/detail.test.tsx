import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ProtocoleEnregistre } from "@/lib/data/protocoles";
import { DetailProtocole } from "./detail";

vi.mock("./actions", () => ({ creer: vi.fn(), modifier: vi.fn(), executer: vi.fn(), archiver: vi.fn(), supprimer: vi.fn() }));

const protocole: ProtocoleEnregistre = {
  id: 4,
  nom: "Panneaux",
  categorie: "énergie",
  periodiciteJours: 7,
  archive: false,
  etapes: [
    { id: 10, libelle: "Nettoyer", critere: null },
    { id: 11, libelle: "Mesurer la tension", critere: "tension ≥ 12 V" },
  ],
};

describe("détail d'un protocole", () => {
  it("propose chaque étape à valider et invite à une première exécution", () => {
    render(<DetailProtocole protocole={protocole} executions={[]} erreur={null} />);
    expect(screen.getByRole("heading", { name: "Panneaux" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "2. Mesurer la tension" })).toBeInTheDocument();
    expect(screen.getByText("Critère : tension ≥ 12 V")).toBeInTheDocument();
    const [, nonConforme] = screen.getAllByRole("radio");
    expect(nonConforme).toHaveAttribute("name", "etat-10");
    expect(screen.getAllByRole("radio", { name: "Non conforme" })).toHaveLength(2);
    expect(document.querySelector('input[name="etapes"]')).toHaveValue("10,11");
    expect(screen.getByText("Aucune exécution enregistrée.")).toBeInTheDocument();
    expect(screen.getByText("Modifier ce protocole")).toBeInTheDocument();
    expect(screen.getByLabelText("Nom")).toHaveValue("Panneaux");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("affiche l'historique avec les étapes non conformes et signale une exécution incomplète", () => {
    render(
      <DetailProtocole
        protocole={protocole}
        erreur="Le protocole a été modifié entre-temps, rouvre-le pour l'exécuter."
        executions={[
          { id: 2, date: "2026-12-03T08:15:00.000Z", conforme: true, nonConformes: [] },
          {
            id: 1,
            date: "2026-12-01T08:00:00.000Z",
            conforme: false,
            nonConformes: [
              { libelle: "Nettoyer", remarque: "" },
              { libelle: "Mesurer la tension", remarque: "11,2 V" },
            ],
          },
        ]}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("modifié entre-temps");
    expect(screen.getByText("CONFORME")).toBeInTheDocument();
    expect(screen.getByText("NON CONFORME")).toBeInTheDocument();
    expect(screen.getByText("2026-12-03 10:15 (heure du Namib)", { exact: false })).toBeInTheDocument();
    expect(screen.getByText("Mesurer la tension : 11,2 V")).toBeInTheDocument();
    expect(screen.getByText("Nettoyer").tagName).toBe("LI");
  });

  it("propose d'archiver un protocole en service", () => {
    render(<DetailProtocole protocole={protocole} executions={[]} erreur={null} />);
    expect(screen.getByRole("button", { name: "Archiver ce protocole" })).toBeInTheDocument();
    expect(screen.queryByText(/Protocole archivé/)).not.toBeInTheDocument();
  });

  it("montre l'historique d'un protocole archivé et propose de le réactiver, sans l'exécuter ni le modifier", () => {
    const executions = [{ id: 1, date: "2026-12-01T08:00:00.000Z", conforme: true, nonConformes: [] }];
    render(<DetailProtocole protocole={{ ...protocole, archive: true }} executions={executions} erreur={null} />);
    expect(screen.getByText(/Protocole archivé/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Réactiver ce protocole" })).toBeInTheDocument();
    expect(screen.getByText("CONFORME")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Enregistrer l'exécution" })).not.toBeInTheDocument();
    expect(screen.queryByText("Modifier ce protocole")).not.toBeInTheDocument();
    expect(screen.getByText("Supprimer ce protocole et son historique")).toBeInTheDocument();
  });
});
