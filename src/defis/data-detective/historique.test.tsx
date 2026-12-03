import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { EquipementEnregistre } from "@/lib/data/sortie";
import type { Decision } from "./decisions";
import { detecterDoublons, rejouer, type Choix, type Sortie } from "./doublons";
import { Historique } from "./historique";

const radio = (id: number): EquipementEnregistre => ({
  id,
  nom: "Radio",
  categorie: "communication",
  quantite: 1,
  operationnel: true,
  batterie: 80,
  autonomie: 20,
});

function decision(id: number, choix: Choix, sortie: Sortie | null): Decision {
  const lignes = [radio(4), radio(5)];
  const [anomalie] = detecterDoublons(lignes);
  return {
    id,
    date: "2026-12-03T21:00:00Z",
    choix,
    motif: `motif ${id}`,
    details: { signature: anomalie.signature, lignes, sortie, ...rejouer(lignes, anomalie, sortie) },
  };
}

describe("historique des décisions", () => {
  it("le dit quand rien n'a été décidé", () => {
    render(<Historique decisions={[]} />);
    expect(screen.getByText("Aucune décision pour le moment.")).toBeInTheDocument();
  });

  it("garde le motif, les lignes retirées et la comparaison", () => {
    render(<Historique decisions={[decision(2, "corrigee", { heures: 1, difficulte: "facile" }), decision(1, "a_verifier", null)]} />);
    expect(screen.getByText("Décisions enregistrées (2)")).toBeInTheDocument();
    expect(screen.getByText("Correction acceptée")).toBeInTheDocument();
    expect(screen.getByText("Anomalie laissée à vérifier")).toBeInTheDocument();
    expect(screen.getByText("Motif : motif 2")).toBeInTheDocument();
    expect(screen.getByText("Sortie examinée : 1 h (facile).")).toBeInTheDocument();
    expect(screen.getByText("Aucune sortie précisée.")).toBeInTheDocument();
    expect(screen.getByRole("table", { name: "Lignes avant correction (seule la n° 4 a été gardée)" })).toHaveTextContent("80 %");
    expect(screen.getAllByRole("row", { name: /Verdict PAS PRÊT PAS PRÊT/ })).toHaveLength(1);
  });

  it("nomme la ligne réellement gardée par la décision", () => {
    const recente = decision(3, "corrigee", null);
    render(<Historique decisions={[{ ...recente, details: { ...recente.details, conservee: 5 } }]} />);
    expect(screen.getByRole("table", { name: "Lignes avant correction (seule la n° 5 a été gardée)" })).toBeInTheDocument();
  });
});
