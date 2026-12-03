import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { creer } from "./actions";
import { FormulaireProtocole } from "./formulaire";

vi.mock("./actions", () => ({ creer: vi.fn() }));

/** Accepté par le navigateur, refusé par le serveur : 31 étapes. */
const tape = { nom: "Bilan", categorie: "eau", periodicite: "3", etapes: `${"Pouls\n".repeat(30)}Tension | < 14` };

function remplir() {
  fireEvent.change(screen.getByLabelText("Nom"), { target: { value: tape.nom } });
  fireEvent.change(screen.getByLabelText("Catégorie"), { target: { value: tape.categorie } });
  fireEvent.change(screen.getByLabelText(/Tous les combien de jours/), { target: { value: tape.periodicite } });
  fireEvent.change(screen.getByLabelText(/Étapes : une par ligne/), { target: { value: tape.etapes } });
}

async function envoyer(bouton: string) {
  await act(async () => fireEvent.click(screen.getByRole("button", { name: bouton })));
}

describe("formulaire de création d'un protocole", () => {
  it("démarre vide, sans message", () => {
    render(<FormulaireProtocole />);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Nom")).toHaveValue("");
    expect(screen.getByLabelText("Catégorie")).toHaveValue("santé");
  });

  it("garde le texte tapé et affiche la raison précise d'un refus", async () => {
    vi.mocked(creer).mockImplementation(async (_etat, formData) => {
      expect(Object.fromEntries(formData)).toEqual(tape);
      return { erreur: "trop_etapes", valeurs: tape };
    });
    render(<FormulaireProtocole />);
    remplir();
    await envoyer("Créer le protocole");
    expect(screen.getByRole("alert")).toHaveTextContent("Protocole non créé. 30 étapes au plus.");
    expect(screen.getByLabelText("Nom")).toHaveValue("Bilan");
    expect(screen.getByLabelText("Catégorie")).toHaveValue("eau");
    expect(screen.getByLabelText(/Tous les combien de jours/)).toHaveValue(3);
    expect(screen.getByLabelText(/Étapes : une par ligne/)).toHaveValue(tape.etapes);
  });
});
