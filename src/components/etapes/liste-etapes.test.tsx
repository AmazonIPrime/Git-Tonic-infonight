import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { idEtape, type Etape } from "@/lib/domain/etapes";
import { ListeEtapes } from "./liste-etapes";

// Étapes factices de test.
const nouvelle = (nom: string, lon: number): Etape => ({ id: idEtape({ lat: -24, lon }), lat: -24, lon, nom });
const DEPART = [nouvelle("Puits", 15.2), nouvelle("Dune", 15.5), nouvelle("Camp", 15.8)];

/** La liste dans un parent qui garde l'état, comme le panneau d'itinéraire. */
function Banc({ initiales = DEPART, surVide }: Readonly<{ initiales?: Etape[]; surVide?: () => void }>) {
  const [etapes, setEtapes] = useState(initiales);
  return <ListeEtapes etapes={etapes} surChange={setEtapes} surVide={surVide} className="mt-2" />;
}

/** Un parent qui ajoute aussi des étapes par lui-même (recherche), pendant que la liste est affichée. */
function BancExterne() {
  const [etapes, setEtapes] = useState(DEPART);
  return (
    <>
      <input aria-label="Recherche d'étape" onChange={() => setEtapes((l) => [...l, nouvelle("Puits sud", 15.9)])} />
      <ListeEtapes etapes={etapes} surChange={setEtapes} />
    </>
  );
}

const noms = () => screen.getAllByRole("listitem").map((li) => li.textContent);
const bouton = (nom: string) => screen.getByRole("button", { name: nom });

describe("ListeEtapes", () => {
  it("affiche une rangée par étape, numérotée, avec des boutons nommés", () => {
    const { container } = render(<Banc />);
    expect(screen.getByRole("list", { name: "Étapes" })).toBeInTheDocument();
    expect(noms()).toEqual(["1Puits", "2Dune", "3Camp"]);
    expect(bouton("Monter l'étape 1 : Puits")).toBeDisabled();
    expect(bouton("Descendre l'étape 3 : Camp")).toBeDisabled();
    expect(bouton("Retirer l'étape 2 : Dune")).toBeEnabled();
    expect(container.firstChild).toHaveClass("mt-2");
  });

  it("garde des boutons neutres de 44 px, sans bleu", () => {
    render(<Banc />);
    for (const b of screen.getAllByRole("button")) {
      expect(b).toHaveClass("size-11");
      expect(b.className).not.toMatch(/accent/);
    }
  });

  it("monte une étape, annonce sa place et garde le focus sur elle", () => {
    render(<Banc />);
    fireEvent.click(bouton("Monter l'étape 3 : Camp"));
    expect(noms()).toEqual(["1Puits", "2Camp", "3Dune"]);
    expect(screen.getByRole("status")).toHaveTextContent("Camp : étape 2 sur 3.");
    expect(document.activeElement).toBe(bouton("Monter l'étape 2 : Camp"));
  });

  it("passe le focus au bouton voisin quand l'étape arrive en tête ou en fin", () => {
    render(<Banc />);
    fireEvent.click(bouton("Monter l'étape 2 : Dune"));
    expect(noms()).toEqual(["1Dune", "2Puits", "3Camp"]);
    expect(document.activeElement).toBe(bouton("Descendre l'étape 1 : Dune"));
    fireEvent.click(bouton("Descendre l'étape 2 : Puits"));
    expect(noms()).toEqual(["1Dune", "2Camp", "3Puits"]);
    expect(document.activeElement).toBe(bouton("Monter l'étape 3 : Puits"));
  });

  it("se réordonne au clavier avec Alt et les flèches, sans effet ailleurs", () => {
    render(<Banc />);
    const retirer = bouton("Retirer l'étape 1 : Puits");
    fireEvent.keyDown(retirer, { key: "ArrowDown", altKey: true });
    expect(noms()).toEqual(["1Dune", "2Puits", "3Camp"]);
    // Le focus reste sur le bouton où l'on était, dans la rangée de l'étape déplacée.
    expect(document.activeElement).toBe(bouton("Retirer l'étape 2 : Puits"));
    fireEvent.keyDown(document.activeElement as Element, { key: "ArrowUp", altKey: true });
    expect(noms()).toEqual(["1Puits", "2Dune", "3Camp"]);
    expect(document.activeElement).toBe(bouton("Retirer l'étape 1 : Puits"));
    // Sans Alt, autre touche, ou au bout de la liste : rien ne bouge.
    fireEvent.keyDown(bouton("Monter l'étape 2 : Dune"), { key: "ArrowUp" });
    fireEvent.keyDown(bouton("Retirer l'étape 2 : Dune"), { key: "Enter", altKey: true });
    fireEvent.keyDown(bouton("Retirer l'étape 1 : Puits"), { key: "ArrowUp", altKey: true });
    fireEvent.keyDown(bouton("Retirer l'étape 3 : Camp"), { key: "ArrowDown", altKey: true });
    expect(noms()).toEqual(["1Puits", "2Dune", "3Camp"]);
  });

  it("retire une étape et met le focus sur la suivante, ou la précédente en fin de liste", () => {
    render(<Banc />);
    fireEvent.click(bouton("Retirer l'étape 1 : Puits"));
    expect(noms()).toEqual(["1Dune", "2Camp"]);
    expect(screen.getByRole("status")).toHaveTextContent("Étape Puits retirée.");
    expect(document.activeElement).toBe(bouton("Retirer l'étape 1 : Dune"));
    fireEvent.click(bouton("Retirer l'étape 2 : Camp"));
    expect(document.activeElement).toBe(bouton("Retirer l'étape 1 : Dune"));
  });

  it("prévient le parent quand la dernière étape est retirée, et garde l'annonce", () => {
    const surVide = vi.fn();
    render(<Banc initiales={[DEPART[0]]} surVide={surVide} />);
    fireEvent.click(bouton("Retirer l'étape 1 : Puits"));
    expect(surVide).toHaveBeenCalledOnce();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Étape Puits retirée.");
  });

  it("ne vole pas le focus quand la liste change ailleurs (étape ajoutée depuis la recherche)", () => {
    render(<BancExterne />);
    fireEvent.click(bouton("Retirer l'étape 2 : Dune"));
    expect(document.activeElement).toBe(bouton("Retirer l'étape 2 : Camp"));
    const saisie = screen.getByLabelText("Recherche d'étape");
    saisie.focus();
    fireEvent.change(saisie, { target: { value: "Puits" } });
    expect(noms()).toEqual(["1Puits", "2Camp", "3Puits sud"]);
    expect(document.activeElement).toBe(saisie);
  });

  it("supporte l'absence de rappel surVide et une liste vide", () => {
    render(<Banc initiales={[DEPART[1]]} />);
    act(() => bouton("Retirer l'étape 1 : Dune").click());
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
  });

  it("garde le focus sur « Descendre » quand on remonte l'étape au clavier depuis ce bouton", () => {
    render(<Banc initiales={[...DEPART, nouvelle("Gué", 15.9)]} />);
    fireEvent.keyDown(bouton("Descendre l'étape 3 : Camp"), { key: "ArrowUp", altKey: true });
    expect(noms()).toEqual(["1Puits", "2Camp", "3Dune", "4Gué"]);
    expect(document.activeElement).toBe(bouton("Descendre l'étape 2 : Camp"));
  });

  it("oublie la cible du focus si le parent refuse le changement (pas de vol de focus plus tard)", () => {
    function BancRefus() {
      const [etapes, setEtapes] = useState(DEPART);
      return (
        <>
          <input aria-label="Recherche d'étape" onChange={() => setEtapes((l) => [...l, nouvelle("Puits sud", 15.9)])} />
          <ListeEtapes etapes={etapes} surChange={() => undefined} />
        </>
      );
    }
    render(<BancRefus />);
    fireEvent.click(bouton("Monter l'étape 3 : Camp"));
    expect(noms()).toEqual(["1Puits", "2Dune", "3Camp"]);
    const saisie = screen.getByLabelText("Recherche d'étape");
    saisie.focus();
    fireEvent.change(saisie, { target: { value: "P" } });
    expect(noms()).toHaveLength(4);
    expect(document.activeElement).toBe(saisie);
  });

  it("annonce de nouveau un message identique (deux étapes du même nom retirées)", () => {
    render(<Banc initiales={[nouvelle("Puits", 15.2), nouvelle("Puits", 15.5), nouvelle("Camp", 15.8)]} />);
    const statut = screen.getByRole("status");
    fireEvent.click(bouton("Retirer l'étape 1 : Puits"));
    const premier = statut.textContent;
    expect(statut).toHaveTextContent("Étape Puits retirée.");
    fireEvent.click(bouton("Retirer l'étape 1 : Puits"));
    expect(statut).toHaveTextContent("Étape Puits retirée.");
    expect(statut.textContent).not.toBe(premier);
  });
});
