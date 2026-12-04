import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FormulaireConstantes, HistoriqueConstantes } from "./constantes";

vi.mock("./actions", () => ({ enregistrer: vi.fn() }));

describe("constantes de l'explorateur", () => {
  it("propose la mesure par la caméra à côté de la saisie manuelle du pouls", () => {
    render(<FormulaireConstantes erreur={false} position={null} />);
    expect(screen.getByRole("button", { name: "Mesurer mon pouls avec la caméra" })).toHaveAttribute("type", "button");
    expect(screen.getByLabelText(/Fréquence cardiaque au repos/)).toBeRequired();
    expect(document.querySelector('input[name="sourcePouls"]')).toHaveValue("saisie");
  });

  it("indique les pouls mesurés par la caméra dans l'historique", () => {
    const commun = { eauLitres: 2, symptomes: [], saisie: "2026-12-03T08:00:00.000Z" };
    render(
      <HistoriqueConstantes
        historique={[
          { ...commun, id: 2, frequenceCardiaque: 72, sourcePouls: "camera" },
          { ...commun, id: 1, frequenceCardiaque: 80, sourcePouls: "saisie" },
        ]}
      />,
    );
    const lignes = screen.getAllByRole("listitem").map((l) => l.textContent);
    expect(lignes).toEqual(["2026-12-03 08:00 UTC : 72 bpm (mesuré par caméra), 2 L d'eau", "2026-12-03 08:00 UTC : 80 bpm, 2 L d'eau"]);
  });
});
