import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { supprimerUnTrajet } from "@/app/trajet/actions";
import { SupprimerTrajet } from "./supprimer-trajet";

vi.mock("@/app/trajet/actions", () => ({ supprimerUnTrajet: vi.fn() }));

beforeAll(() => {
  // jsdom n'implémente ni showModal ni close : comportement minimal du dialog natif.
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
});

beforeEach(() => vi.mocked(supprimerUnTrajet).mockReset());

const corbeille = () => screen.getByRole("button", { name: "Supprimer le trajet Dune 45" });
const boite = () => document.querySelector("dialog") as HTMLDialogElement;

function ouvrir() {
  render(<SupprimerTrajet id={7} nom="Dune 45" />);
  fireEvent.click(corbeille());
}

describe("suppression d'un trajet", () => {
  it("demande confirmation dans une boîte modale, focus sur « Annuler »", () => {
    ouvrir();
    expect(boite()).toHaveAttribute("open");
    expect(screen.getByRole("dialog", { name: "Supprimer « Dune 45 » ?" })).toBeInTheDocument();
    expect(screen.getByText("Cette action est définitive.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Annuler" })).toHaveFocus();
    expect(screen.getByRole("button", { name: "Supprimer" })).toHaveClass("text-danger");
  });

  it("garde la flèche d'un titre « Départ → Arrivée » avec le départ (pas de ligne qui commence par « → »)", () => {
    render(<SupprimerTrajet id={8} nom="Sesriem → Sossusvlei" />);
    expect(document.querySelector("dialog h2")?.textContent).toBe("Supprimer « Sesriem → Sossusvlei » ?");
  });

  it("« Annuler » ou un clic sur le fond referment sans rien supprimer", () => {
    ouvrir();
    fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
    expect(boite()).not.toHaveAttribute("open");
    fireEvent.click(corbeille());
    // Clic dans la boîte (sur le titre) : elle reste ouverte ; sur le fond (le dialog lui-même) : elle se ferme.
    fireEvent.click(screen.getByText("Cette action est définitive."));
    expect(boite()).toHaveAttribute("open");
    fireEvent.click(boite());
    expect(boite()).not.toHaveAttribute("open");
    expect(supprimerUnTrajet).not.toHaveBeenCalled();
  });

  it("« Supprimer » appelle la Server Action avec l'identifiant, puis referme", async () => {
    ouvrir();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Supprimer" }));
    });
    expect(supprimerUnTrajet).toHaveBeenCalledTimes(1);
    const donnees = vi.mocked(supprimerUnTrajet).mock.calls[0][0];
    expect(donnees.get("id")).toBe("7");
    expect(boite()).not.toHaveAttribute("open");
  });
});
