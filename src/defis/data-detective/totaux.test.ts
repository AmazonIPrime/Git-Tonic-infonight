import { describe, expect, it, vi } from "vitest";
import * as domaine from "@/lib/domain/sortie";
import { totaux } from "./doublons";

describe("totaux affichés avec les sources", () => {
  it("viennent du domaine, sans relire le texte de ses messages", () => {
    const calcul = vi.spyOn(domaine, "evaluerPaquetage");
    const gourde: domaine.Equipement = {
      nom: "Gourde",
      categorie: "eau",
      quantite: 1.5,
      operationnel: true,
      batterie: null,
      autonomie: null,
    };
    expect(totaux([gourde, { ...gourde, operationnel: false }])).toEqual({ eauLitres: 1.5, vivresKcal: 0 });
    expect(calcul).not.toHaveBeenCalled();
    calcul.mockRestore();
  });
});
