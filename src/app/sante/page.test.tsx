import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import PageSante from "./page";

/** La météo ne répond jamais (Open-Meteo injoignable) : son bloc reste en attente. */
vi.mock("./contenu", () => ({
  ContenuSante: () => {
    throw new Promise(() => {});
  },
}));
vi.mock("./robots", () => ({ ContenuRobots: () => <p>Alertes des robots</p> }));

describe("page Environnement et santé", () => {
  it("affiche son titre, et les robots avant la météo sans attendre sa réponse", () => {
    render(<PageSante params={Promise.resolve({})} searchParams={Promise.resolve({})} />);
    expect(screen.getByRole("heading", { level: 1, name: "Environnement et santé" })).toBeInTheDocument();
    const robots = screen.getByText("Alertes des robots");
    const attenteMeteo = screen.getByText("Lecture des conditions et des constantes…");
    expect(robots.compareDocumentPosition(attenteMeteo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
