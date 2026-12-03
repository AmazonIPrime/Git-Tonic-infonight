import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ProtocoleResume } from "@/lib/data/protocoles";
import { FormulaireProtocole, ListeProtocoles } from "./liste";

vi.mock("./actions", () => ({ creer: vi.fn() }));

const maintenant = new Date("2026-12-03T21:00:00Z");
const resume: ProtocoleResume = {
  id: 1,
  nom: "Panneaux",
  categorie: "énergie",
  periodiciteJours: 7,
  nombreEtapes: 2,
  derniereExecution: "2026-12-01T08:00:00Z",
  dernierConforme: true,
};

describe("liste des protocoles", () => {
  it("invite à créer le premier protocole", () => {
    render(<ListeProtocoles protocoles={[]} maintenant={maintenant} />);
    expect(screen.getByText(/Aucun protocole pour l'instant/)).toBeInTheDocument();
  });

  it("met les retards en haut et les signale", () => {
    render(
      <ListeProtocoles
        maintenant={maintenant}
        protocoles={[
          resume,
          { ...resume, id: 2, nom: "Bilan", periodiciteJours: 1, dernierConforme: false },
          { ...resume, id: 3, nom: "Robot", derniereExecution: null, dernierConforme: null },
        ]}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("1 protocole en retard");
    const liens = screen.getAllByRole("link");
    expect(liens.map((l) => l.textContent)).toEqual(["Exécuter Bilan", "Exécuter Robot", "Exécuter Panneaux"]);
    expect(liens[0]).toHaveAttribute("href", "/protocoles?protocole=2");
    expect(screen.getByText("EN RETARD de 1 jour (dû le 2026-12-02)")).toBeInTheDocument();
    expect(screen.getByText(/Dernière exécution NON CONFORME/)).toBeInTheDocument();
    expect(screen.getByText(/Dernière exécution conforme/)).toBeInTheDocument();
  });

  it("compte plusieurs retards", () => {
    render(<ListeProtocoles maintenant={maintenant} protocoles={[1, 2].map((id) => ({ ...resume, id, periodiciteJours: 1 }))} />);
    expect(screen.getByRole("alert")).toHaveTextContent("2 protocoles en retard");
  });

  it("propose le formulaire de création et signale une saisie refusée", () => {
    const { rerender } = render(<FormulaireProtocole erreur={false} />);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    rerender(<FormulaireProtocole erreur />);
    expect(screen.getByRole("alert")).toHaveTextContent("Saisie incomplète");
    expect(screen.getByRole("button", { name: "Créer le protocole" })).toBeInTheDocument();
  });
});
