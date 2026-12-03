import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BoutonEnvoi } from "./bouton-envoi";

describe("bouton d'envoi", () => {
  it("se désactive pendant l'envoi", async () => {
    let terminer = () => {};
    const action = () => new Promise<void>((fin) => (terminer = fin));
    render(
      <form action={action}>
        <BoutonEnvoi texte="Enregistrer" />
      </form>,
    );
    expect(screen.getByRole("button", { name: "Enregistrer" })).toBeEnabled();
    await act(async () => fireEvent.click(screen.getByRole("button")));
    expect(screen.getByRole("button", { name: "Envoi en cours…" })).toBeDisabled();
    await act(async () => terminer());
    expect(screen.getByRole("button", { name: "Enregistrer" })).toBeEnabled();
  });
});
