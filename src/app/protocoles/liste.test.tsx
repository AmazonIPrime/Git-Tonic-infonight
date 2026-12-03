import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ProtocoleResume } from "@/lib/data/protocoles";
import { ListeProtocoles, ProtocolesArchives } from "./liste";

const maintenant = new Date("2026-12-03T21:00:00Z");
const resume: ProtocoleResume = {
  id: 1,
  nom: "Panneaux",
  categorie: "énergie",
  periodiciteJours: 7,
  archive: false,
  creeLe: "2026-11-20T08:00:00Z",
  nombreEtapes: 2,
  derniereExecution: "2026-12-01T08:00:00Z",
  dernierConforme: true,
};

describe("liste des protocoles", () => {
  it("invite à créer le premier protocole", () => {
    render(<ListeProtocoles protocoles={[]} maintenant={maintenant} />);
    expect(screen.getByText(/Aucun protocole en service pour l'instant/)).toBeInTheDocument();
  });

  it("met les retards en haut et les signale", () => {
    render(
      <ListeProtocoles
        maintenant={maintenant}
        protocoles={[
          resume,
          { ...resume, id: 2, nom: "Bilan", periodiciteJours: 1, dernierConforme: false },
          { ...resume, id: 3, nom: "Camp", periodiciteJours: null, derniereExecution: null, dernierConforme: null },
        ]}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("1 protocole en retard ou à refaire");
    const liens = screen.getAllByRole("link");
    expect(liens.map((l) => l.textContent)).toEqual(["Exécuter Bilan", "Exécuter Camp", "Exécuter Panneaux"]);
    expect(liens[0]).toHaveAttribute("href", "/protocoles?protocole=2");
    expect(screen.getByText("EN RETARD de 1 jour (dû le 2026-12-02)")).toBeInTheDocument();
    expect(screen.getByText(/Dernière exécution NON CONFORME/)).toBeInTheDocument();
    expect(screen.getByText(/Dernière exécution conforme/)).toBeInTheDocument();
    expect(screen.getByText(/Jamais exécuté/)).toBeInTheDocument();
  });

  it("compte dans le bandeau un périodique jamais fait et un ponctuel non conforme", () => {
    render(
      <ListeProtocoles
        maintenant={maintenant}
        protocoles={[
          { ...resume, id: 1, nom: "Robot", derniereExecution: null, dernierConforme: null },
          { ...resume, id: 2, nom: "Radio", periodiciteJours: null, dernierConforme: false },
        ]}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("2 protocoles en retard ou à refaire");
    expect(screen.getByText("EN RETARD de 13 jours (dû le 2026-11-20)")).toBeInTheDocument();
    expect(screen.getByText("À REFAIRE : dernière exécution non conforme")).toBeInTheDocument();
  });

  it("range les archivés dans une section repliée qui ouvre leur historique", () => {
    const { container, rerender } = render(<ProtocolesArchives protocoles={[]} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<ProtocolesArchives protocoles={[{ ...resume, archive: true }]} />);
    expect(screen.getByText("Archivés (1)").tagName).toBe("SUMMARY");
    expect(screen.getByRole("link", { name: "Voir Panneaux" })).toHaveAttribute("href", "/protocoles?protocole=1");
    expect(screen.getByText(/Dernière exécution conforme/)).toBeInTheDocument();
  });
});
