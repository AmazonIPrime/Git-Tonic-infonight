import { render, screen } from "@testing-library/react";
import { useFormStatus } from "react-dom";
import { describe, expect, it, vi } from "vitest";
import { BoutonEnvoi } from "./bouton-envoi";

vi.mock("react-dom", async (original) => ({ ...(await original<typeof import("react-dom")>()), useFormStatus: vi.fn() }));

type Etat = ReturnType<typeof useFormStatus>;
const auRepos: Etat = { pending: false, data: null, method: null, action: null };
const enEnvoi: Etat = { pending: true, data: new FormData(), method: "post", action: "/protocoles" };

describe("bouton d'envoi", () => {
  it("s'utilise normalement hors envoi", () => {
    vi.mocked(useFormStatus).mockReturnValue(auRepos);
    render(<BoutonEnvoi enCours="Envoi…">Créer</BoutonEnvoi>);
    expect(screen.getByRole("button", { name: "Créer" })).toBeEnabled();
  });

  it("se désactive pendant l'envoi", () => {
    vi.mocked(useFormStatus).mockReturnValue(enEnvoi);
    render(<BoutonEnvoi enCours="Envoi…">Créer</BoutonEnvoi>);
    expect(screen.getByRole("button", { name: "Envoi…" })).toBeDisabled();
  });
});
