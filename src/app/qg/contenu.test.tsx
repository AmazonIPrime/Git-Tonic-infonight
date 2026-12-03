import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { derniersSignesParType, listerRelances, listerSignesVie, listerTests } from "@/lib/data/qg";
import { formaterHorodatage } from "@/lib/domain/qg";
import { ContenuQg } from "./contenu";

vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("@/lib/data/qg", () => ({ listerTests: vi.fn(), listerSignesVie: vi.fn(), derniersSignesParType: vi.fn(), listerRelances: vi.fn() }));
vi.mock("./activite", () => ({ Activite: () => null }));
vi.mock("./alerte-sonore", () => ({ AlerteSonore: ({ statut }: { statut: string }) => <p>alerte sonore : {statut}</p> }));
vi.mock("./bouton-bien-etre", () => ({ BoutonBienEtre: () => <button>Je vais bien</button> }));
vi.mock("./rafraichisseur", () => ({ Rafraichisseur: () => <p>rafraîchissement automatique</p> }));
vi.mock("./surveillance", () => ({ Surveillance: () => <p>surveillance active</p> }));
vi.mock("./test-vigilance", () => ({ TestVigilance: () => null }));

async function afficher() {
  render(await ContenuQg());
}

describe("contenu de la page QG", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-03T22:00:00Z"));
    vi.mocked(listerTests).mockReturnValue([]);
    vi.mocked(listerSignesVie).mockReturnValue([]);
    vi.mocked(listerRelances).mockReturnValue([]);
    // Par défaut, l'état est évalué sur les mêmes signes que l'historique affiché.
    vi.mocked(derniersSignesParType).mockImplementation(() => vi.mocked(listerSignesVie)());
  });
  afterEach(() => vi.useRealTimers());

  it("part vide avec un message d'invite", async () => {
    await afficher();
    expect(screen.getByRole("button", { name: "Je vais bien" })).toBeInTheDocument();
    expect(screen.getByText("rafraîchissement automatique")).toBeInTheDocument();
    expect(screen.getByText("surveillance active")).toBeInTheDocument();
    expect(screen.getByText("À SURVEILLER")).toBeInTheDocument();
    expect(screen.getByText("Aucun signe de vie enregistré pour l'instant.")).toBeInTheDocument();
    expect(screen.getByText(/Aucun test passé/)).toBeInTheDocument();
    expect(screen.getByText(/Aucun check-in ni mouvement/)).toBeInTheDocument();
  });

  it("montre le dernier signe de vie et l'historique", async () => {
    vi.mocked(listerTests).mockReturnValue([{ id: 1, date: "2026-12-03T21:30:00.000Z", tempsMedianMs: 320, fauxDeparts: 0, niveau: "bonne" }]);
    vi.mocked(listerSignesVie).mockReturnValue([
      { id: 2, date: "2026-12-03T21:55:00.000Z", type: "mouvement", intensite: 2.4 },
      { id: 1, date: "2026-12-03T21:50:00.000Z", type: "checkin", intensite: null },
    ]);
    await afficher();
    expect(screen.getByText("OK")).toBeInTheDocument();
    const ici = (date: string) => formaterHorodatage(`2026-12-03T${date}:00.000Z`);
    expect(screen.getByText(/Dernier signe de vie/)).toHaveTextContent(
      `Dernier signe de vie : mouvement détecté le ${ici("21:55")}, il y a 5 min.`,
    );
    expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      `${ici("21:30")} : 320 ms, 0 faux départ(s), vigilance bonne`,
      `${ici("21:55")} : mouvement détecté (2.4 m/s²)`,
      `${ici("21:50")} : « Je vais bien »`,
    ]);
    expect(screen.getAllByRole("time")[0]).toHaveAttribute("dateTime", "2026-12-03T21:55:00.000Z");
  });

  it("passe en alerte après une longue inactivité", async () => {
    vi.mocked(listerTests).mockReturnValue([{ id: 1, date: "2026-12-03T20:00:00.000Z", tempsMedianMs: 700, fauxDeparts: 2, niveau: "degradee" }]);
    await afficher();
    expect(screen.getByText("ALERTE")).toBeInTheDocument();
    expect(screen.getByText("alerte sonore : alerte")).toBeInTheDocument();
    expect(screen.getByText("Aucun signe de vie depuis 120 min.")).toBeInTheDocument();
    expect(screen.getByText("Dernier test : vigilance dégradée.")).toBeInTheDocument();
  });

  it("passe en alerte tout de suite quand l'explorateur ne répond pas à la relance", async () => {
    vi.mocked(listerSignesVie).mockReturnValue([{ id: 1, date: "2026-12-03T21:35:00.000Z", type: "checkin", intensite: null }]);
    vi.mocked(listerRelances).mockReturnValue([{ id: 1, date: "2026-12-03T21:58:00.000Z" }]);
    await afficher();
    expect(screen.getByText("ALERTE")).toBeInTheDocument();
    expect(screen.getByText("L'explorateur ne répond pas à la relance « Tout va bien ? » (signalé il y a 2 min).")).toBeInTheDocument();
    expect(screen.getByText("Relances « Tout va bien ? » restées sans réponse")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toContain(`${formaterHorodatage("2026-12-03T21:58:00.000Z")} : pas de réponse`);
    expect(screen.getByText(/Dernier signe de vie/)).toHaveTextContent("« Je vais bien »");
  });

  it("évalue l'état sur le dernier signe de chaque type, pas seulement sur l'historique affiché", async () => {
    vi.mocked(derniersSignesParType).mockReturnValue([{ type: "checkin", date: "2026-12-03T21:59:00.000Z" }]);
    vi.mocked(listerRelances).mockReturnValue([{ id: 1, date: "2026-12-03T21:58:00.000Z" }]);
    await afficher();
    expect(screen.getByText("OK")).toBeInTheDocument();
  });
});
