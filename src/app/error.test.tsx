import { act, fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import PageErreur from "./error";
import { MESSAGE_HORS_LIGNE, MESSAGE_PAR_DEFAUT, TITRE_ERREUR } from "./message-erreur";

function afficher(error: unknown = new Error("panne")) {
  const retry = vi.fn();
  render(<PageErreur error={error} retry={retry} />);
  return retry;
}

describe("page d'erreur", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("affiche un message calme, un bouton Réessayer et le retour à l'accueil", () => {
    afficher();
    expect(screen.getByRole("heading", { level: 1, name: TITRE_ERREUR })).toBeInTheDocument();
    expect(screen.getByText(MESSAGE_PAR_DEFAUT)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Retour à l'accueil" })).toHaveAttribute("href", "/");
    expect(screen.queryByText(/Code de diagnostic/)).not.toBeInTheDocument();
  });

  it("rassure sur les données affichées quand il n'y a pas de réseau", () => {
    vi.stubGlobal("navigator", { onLine: false });
    afficher();
    expect(screen.getByText(MESSAGE_HORS_LIGNE)).toBeInTheDocument();
  });

  it("suppose le réseau présent au rendu serveur, faute de le connaître", () => {
    vi.stubGlobal("navigator", { onLine: false });
    expect(renderToString(<PageErreur error={new Error("panne")} retry={vi.fn()} />)).toContain("Rien n&#x27;est perdu");
  });

  it("change de message quand le réseau revient", () => {
    vi.stubGlobal("navigator", { onLine: false });
    afficher();
    vi.stubGlobal("navigator", { onLine: true });
    act(() => {
      globalThis.dispatchEvent(new Event("online"));
    });
    expect(screen.getByText(MESSAGE_PAR_DEFAUT)).toBeInTheDocument();
  });

  it("relance le rendu au clic sur Réessayer", () => {
    const retry = afficher();
    fireEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it("affiche le code de diagnostic s'il existe", () => {
    afficher(Object.assign(new Error("panne"), { digest: "1234567890" }));
    expect(screen.getByText("Code de diagnostic : 1234567890")).toBeInTheDocument();
  });
});
