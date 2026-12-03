import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import PageSortie from "./page";

describe("page Sortie", () => {
  it("affiche le résumé et les anomalies des données de démo", () => {
    render(<PageSortie />);
    expect(screen.getByTestId("resume-paquetage")).toHaveTextContent("Paquetage incomplet. 4/6 équipements obligatoires prêts");
    expect(screen.getByRole("region", { name: "À recharger" })).toHaveTextContent("Radio VHF");
    expect(screen.getByRole("region", { name: "Manquants" })).toHaveTextContent("Rations du jour");
    expect(screen.getByRole("region", { name: "Hors service" })).toHaveTextContent("Drone");
  });
});
