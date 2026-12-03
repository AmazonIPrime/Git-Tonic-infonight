import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { listerEquipements, type EquipementEnregistre } from "@/lib/data/sortie";
import { ControlePaquetage } from "./controle-paquetage";
import { listerDecisions, type Decision } from "./decisions";
import { detecterDoublons, rejouer } from "./doublons";

vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("@/lib/data/sortie", () => ({ listerEquipements: vi.fn() }));
vi.mock("./decisions", () => ({ listerDecisions: vi.fn() }));
vi.mock("./actions", () => ({ decider: vi.fn() }));

const gourde = (id: number): EquipementEnregistre => ({
  id,
  nom: "Gourde",
  categorie: "eau",
  quantite: 1.5,
  operationnel: true,
  batterie: null,
  autonomie: null,
});
const RADIO: EquipementEnregistre = { id: 3, nom: "Radio", categorie: "communication", quantite: 1, operationnel: false, batterie: 50, autonomie: 10 };

async function afficher(params: Record<string, string> = {}) {
  render(await ControlePaquetage({ searchParams: Promise.resolve(params) }));
}

describe("contrôle du paquetage", () => {
  beforeEach(() => {
    vi.mocked(listerEquipements).mockReturnValue([]);
    vi.mocked(listerDecisions).mockReturnValue([]);
  });

  it("dit qu'il n'y a rien à contrôler sans équipement", async () => {
    await afficher();
    expect(screen.getByText("Aucun équipement saisi : rien à contrôler.")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("montre les sources, la règle et l'absence de doublon", async () => {
    vi.mocked(listerEquipements).mockReturnValue([gourde(1), RADIO]);
    await afficher({ heures: "2", difficulte: "facile" });
    expect(screen.getByText("Aucun doublon probable parmi les lignes saisies (2).")).toBeInTheDocument();
    expect(screen.getByText("Total compté : 1.5 L d'eau et 0 kcal de vivres.")).toBeInTheDocument();
    expect(screen.getByText(/eau 0.5 L\/h × 2 h × 1.25 = 1.3 L/)).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "hors service" })).toBeInTheDocument();
  });

  it("rejoue le doublon avant et après, et propose de décider", async () => {
    vi.mocked(listerEquipements).mockReturnValue([gourde(1), gourde(2)]);
    await afficher({ heures: "2", difficulte: "facile", controle: "refuse" });
    expect(screen.getByRole("alert")).toHaveTextContent("Décision non enregistrée");
    const carte = within(screen.getByRole("article", { name: "Doublon probable : Gourde (eau), 2 lignes" }));
    expect(carte.getByRole("row", { name: "Eau comptée 3 L 1.5 L" })).toBeInTheDocument();
    expect(carte.getByRole("row", { name: /Verdict PAS PRÊT PAS PRÊT/ })).toBeInTheDocument();
    expect(carte.getByRole("textbox", { name: "Motif de ta décision" })).toBeRequired();
    expect(carte.getByRole("button", { name: "Accepter la correction" })).toHaveAttribute("value", "corrigee");
    expect(carte.getByRole("button", { name: "Laisser à vérifier" })).toHaveAttribute("value", "a_verifier");
  });

  it("prévient quand les lignes d'un doublon diffèrent", async () => {
    vi.mocked(listerEquipements).mockReturnValue([gourde(1), { ...gourde(2), quantite: 0.5 }]);
    await afficher();
    const carte = screen.getByRole("article", { name: /Doublon probable/ });
    expect(carte).toHaveTextContent("Ces lignes diffèrent (quantité). La correction ne garde que la ligne n° 2, la plus récente");
    expect(carte).toHaveTextContent("garder la ligne n° 2 et retirer la ligne n° 1");
  });

  it("dit sans rien déplier que le doublon rend prêt à tort", async () => {
    const equipements = [
      gourde(1),
      gourde(2),
      { ...RADIO, operationnel: true, batterie: 100, autonomie: 20 },
      { ...gourde(4), nom: "Rations", categorie: "vivres" as const, quantite: 5000 },
      { ...gourde(5), nom: "Trousse", categorie: "securite" as const },
    ];
    vi.mocked(listerEquipements).mockReturnValue(equipements);
    await afficher({ heures: "4", difficulte: "facile" });
    const alerte = screen.getByText(/Ce doublon change le verdict/);
    expect(alerte).toHaveTextContent("PRÊT À PARTIR avec toutes les lignes, PAS PRÊT sans le doublon");
    expect(alerte.closest("details")).toBeNull();
  });

  it("ne signale pas de changement de verdict quand il reste le même", async () => {
    vi.mocked(listerEquipements).mockReturnValue([gourde(1), gourde(2)]);
    await afficher({ heures: "2", difficulte: "facile" });
    expect(screen.queryByText(/Ce doublon change le verdict/)).not.toBeInTheDocument();
  });

  it("rappelle le motif d'une anomalie laissée à vérifier", async () => {
    const equipements = [gourde(1), gourde(2)];
    const [anomalie] = detecterDoublons(equipements);
    const decision: Decision = {
      id: 1,
      date: "2026-12-03T20:00:00Z",
      choix: "a_verifier",
      motif: "à recompter au camp",
      details: { signature: anomalie.signature, lignes: equipements, sortie: null, ...rejouer(equipements, anomalie, null) },
    };
    vi.mocked(listerEquipements).mockReturnValue(equipements);
    vi.mocked(listerDecisions).mockReturnValue([decision]);
    await afficher();
    const carte = screen.getByRole("article", { name: /Doublon probable/ });
    expect(carte).toHaveTextContent("À vérifier depuis le 2026-12-03T20:00:00Z (UTC). Motif : à recompter au camp");
    expect(carte).toHaveTextContent("non calculé (durée et difficulté non précisées)");
  });
});
