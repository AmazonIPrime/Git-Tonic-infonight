import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { signalerBienEtre } from "./actions";
import { BoutonBienEtre } from "./bouton-bien-etre";

vi.mock("./actions", () => ({ signalerBienEtre: vi.fn() }));

function bouton() {
  return screen.getByRole("button", { name: "Je vais bien" });
}

describe("bouton Je vais bien", () => {
  afterEach(() => vi.mocked(signalerBienEtre).mockReset());

  it("affiche l'envoi, désactive le bouton, puis confirme l'heure de réception", async () => {
    let terminer = () => {};
    vi.mocked(signalerBienEtre).mockReturnValue(new Promise<void>((ok) => (terminer = ok)));
    render(<BoutonBienEtre />);
    fireEvent.click(bouton());
    expect(screen.getByRole("status")).toHaveTextContent("Envoi…");
    expect(bouton()).toBeDisabled();
    await act(async () => terminer());
    expect(screen.getByRole("status")).toHaveTextContent(/Reçu par le QG à \d\d:\d\d\./);
    expect(bouton()).toBeEnabled();
  });

  it("dit de réessayer sans réseau, sans faire tomber la page", async () => {
    vi.mocked(signalerBienEtre).mockImplementation(async () => {
      throw new Error("hors ligne");
    });
    render(<BoutonBienEtre />);
    await act(async () => {
      fireEvent.click(bouton());
    });
    expect(screen.getByRole("status")).toHaveTextContent("Non envoyé, pas de réseau : réessaie.");
  });
});
