import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { connection } from "next/server";
import { lireEtatConsolide } from "@/lib/data/qg-etat";
import { acquitterAlerteQg, cloreEvenementQg } from "./actions";
import { ContenuQg } from "./contenu";
import { etatDeTest } from "./tableau/etat-de-test";

vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("@/lib/data/qg-etat", () => ({ lireEtatConsolide: vi.fn() }));
vi.mock("./actions", () => ({ acquitterAlerteQg: vi.fn(), cloreEvenementQg: vi.fn() }));
const recu = vi.hoisted(() => ({ proprietes: null as Record<string, unknown> | null }));
vi.mock("./tableau/tableau-de-bord", () => ({
  TableauDeBord: (p: Record<string, unknown>) => {
    recu.proprietes = p;
    return <p>tableau de bord</p>;
  },
}));

describe("contenu de la page Star Command", () => {
  it("attend la requête, lit l'état consolidé et le confie au tableau avec les actions du QG", async () => {
    const etat = etatDeTest();
    vi.mocked(lireEtatConsolide).mockResolvedValue(etat);
    render(await ContenuQg());
    expect(connection).toHaveBeenCalled();
    expect(screen.getByText("tableau de bord")).toBeInTheDocument();
    expect(recu.proprietes).toEqual({ etatInitial: etat, acquitter: acquitterAlerteQg, clore: cloreEvenementQg });
  });
});
