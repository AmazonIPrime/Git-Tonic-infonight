import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ErreurGlobale from "./global-error";
import { TITRE_ERREUR } from "./message-erreur";

describe("page d'erreur globale", () => {
  it("fournit son propre document en français, le message et la relance", () => {
    const retry = vi.fn();
    render(<ErreurGlobale error={new Error("layout cassé")} retry={retry} />, { container: document });
    expect(document.documentElement).toHaveAttribute("lang", "fr");
    expect(screen.getByRole("heading", { level: 1, name: TITRE_ERREUR })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    expect(retry).toHaveBeenCalledTimes(1);
  });
});
