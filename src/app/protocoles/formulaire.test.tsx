import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ProtocoleEnregistre } from "@/lib/data/protocoles";
import type { EtatSaisie } from "@/lib/domain/protocoles";
import { creer, modifier } from "./actions";
import { FormulaireProtocole } from "./formulaire";

vi.mock("./actions", () => ({ creer: vi.fn(), modifier: vi.fn() }));

/** Accepté par le navigateur, refusé par le serveur : 31 étapes. */
const tape = { nom: "Bilan", categorie: "eau", periodicite: "3", etapes: `${"Pouls\n".repeat(30)}Tension | < 14` };

const champs = {
  nom: () => screen.getByLabelText("Nom"),
  categorie: () => screen.getByLabelText("Catégorie"),
  periodicite: () => screen.getByLabelText(/Tous les combien de jours/),
  etapes: () => screen.getByLabelText(/Étapes : une par ligne/),
};

function remplir() {
  for (const [cle, champ] of Object.entries(champs)) fireEvent.change(champ(), { target: { value: tape[cle as keyof typeof tape] } });
}

/** Envoie le formulaire ; l'action simulée vérifie ce qu'elle reçoit et répond reponse. */
async function envoyer(action: typeof creer, bouton: string, attendu: Record<string, string>, reponse: EtatSaisie) {
  vi.mocked(action).mockImplementation(async (_etat, formData) => {
    expect(Object.fromEntries(formData)).toEqual(attendu);
    return reponse;
  });
  await act(async () => fireEvent.click(screen.getByRole("button", { name: bouton })));
}

function afficheLesValeurs(valeurs: typeof tape) {
  expect(champs.nom()).toHaveValue(valeurs.nom);
  expect(champs.categorie()).toHaveValue(valeurs.categorie);
  expect(champs.periodicite()).toHaveValue(valeurs.periodicite === "" ? null : Number(valeurs.periodicite));
  expect(champs.etapes()).toHaveValue(valeurs.etapes);
}

const protocole: ProtocoleEnregistre = {
  id: 7,
  nom: "Radio",
  categorie: "communication",
  periodiciteJours: null,
  archive: false,
  etapes: [{ id: 1, libelle: "Appeler la base", critere: "réponse reçue" }],
};

describe("formulaire d'un protocole", () => {
  it("démarre vide en création, sans message", () => {
    render(<FormulaireProtocole />);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    afficheLesValeurs({ nom: "", categorie: "santé", periodicite: "", etapes: "" });
  });

  it("garde le texte tapé et affiche la raison précise d'un refus de création", async () => {
    render(<FormulaireProtocole />);
    remplir();
    await envoyer(creer, "Créer le protocole", tape, { erreur: "trop_etapes", valeurs: tape });
    expect(screen.getByRole("alert")).toHaveTextContent("Protocole non créé. 30 étapes au plus.");
    afficheLesValeurs(tape);
  });

  it("pré-remplit la modification, garde le texte refusé puis confirme l'enregistrement", async () => {
    render(<FormulaireProtocole protocole={protocole} />);
    afficheLesValeurs({ nom: "Radio", categorie: "communication", periodicite: "", etapes: "Appeler la base | réponse reçue" });
    remplir();
    await envoyer(modifier, "Enregistrer les modifications", { ...tape, protocole: "7" }, { erreur: "trop_etapes", valeurs: tape });
    expect(screen.getByRole("alert")).toHaveTextContent("Protocole non modifié. 30 étapes au plus.");
    afficheLesValeurs(tape);
    const corrige = { ...tape, etapes: "Pouls" };
    fireEvent.change(champs.etapes(), { target: { value: corrige.etapes } });
    await envoyer(modifier, "Enregistrer les modifications", { ...corrige, protocole: "7" }, { erreur: null, valeurs: corrige });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Modifications enregistrées.");
    afficheLesValeurs(corrige);
  });
});
