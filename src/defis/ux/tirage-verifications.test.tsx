import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { listerEquipements } from "@/lib/data/sortie";
import { lireCarteEnMain, listerObservations } from "./donnees";
import { carte, eau, observation, radio } from "./outils-test";
import { TirageVerifications } from "./tirage-verifications";

vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("@/lib/data/sortie", () => ({ listerEquipements: vi.fn() }));
vi.mock("./donnees", () => ({ listerObservations: vi.fn(), lireCarteEnMain: vi.fn() }));
vi.mock("./actions", () => ({ tirer: vi.fn(), repondre: vi.fn(), reposer: vi.fn() }));

async function afficher(params: Record<string, string> = {}) {
  render(await TirageVerifications({ searchParams: Promise.resolve(params) }));
}

const enregistres = (...equipements: (typeof eau)[]) =>
  vi.mocked(listerEquipements).mockReturnValue(equipements.map((e, i) => ({ ...e, id: i + 1 })));

describe("tirage de vérification", () => {
  beforeEach(() => {
    enregistres();
    vi.mocked(listerObservations).mockReturnValue([]);
    vi.mocked(lireCarteEnMain).mockReturnValue(null);
  });

  it("demande l'équipement quand il n'y a rien à tirer", async () => {
    await afficher();
    expect(screen.getByText(/Aucune carte : saisis ton équipement/)).toBeInTheDocument();
    expect(screen.getByText("Jetons : 0")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("propose de tirer et annonce des cotes non informatives sans historique", async () => {
    enregistres(eau);
    await afficher();
    expect(screen.getByRole("button", { name: "Tirer une carte" })).toBeInTheDocument();
    expect(screen.getByText(/Pioche : 2 carte\(s\), dont 0 prioritaire/)).toBeInTheDocument();
    expect(screen.getByText(/Indique durée et difficulté/)).toBeInTheDocument();
    expect(screen.getByText("Gourde : présence : non informative, 0 observation(s) propre(s), 0 empruntée(s)")).toBeInTheDocument();
  });

  it("signale une carte d'alerte en attente au lieu de proposer d'en tirer une autre", async () => {
    vi.mocked(lireCarteEnMain).mockReturnValue({ numero: 3, cle: "alerte:eau insuffisante" });
    await afficher();
    expect(screen.getByText(/Une carte d'alerte est en main/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Reposer/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Tirer une carte" })).not.toBeInTheDocument();
  });

  it("montre la carte en main, sa priorité et sa cote non informative", async () => {
    enregistres(radio);
    vi.mocked(lireCarteEnMain).mockReturnValue({ numero: 7, cle: "batterie:radio" });
    await afficher({ heures: "10", difficulte: "facile" });
    const main = within(screen.getByRole("article", { name: "Carte tirée" }));
    expect(main.getByText(/Radio : batterie pour 4\.0 h/)).toBeInTheDocument();
    expect(main.getByText("Cote non informative")).toBeInTheDocument();
    expect(main.getByRole("button", { name: /Conforme/ })).toHaveValue("conforme");
    expect(main.getByRole("button", { name: /Problème trouvé/ })).toHaveValue("probleme");
    expect(main.getByRole("button", { name: /Reposer/ })).toBeInTheDocument();
  });

  it("chiffre la cote, signale sa fragilité et ce que la dernière réponse a appris", async () => {
    enregistres(eau);
    const ancienne = "2026-01-01T00:00:00Z";
    vi.mocked(listerObservations).mockReturnValue([observation(carte("presence:gourde"), true, ancienne)]);
    vi.mocked(lireCarteEnMain).mockReturnValue({ numero: 1, cle: "presence:gourde" });
    await afficher();
    expect(screen.getByText("Cote : 67 % de chances de trouver un problème.")).toBeInTheDocument();
    expect(screen.getByText(/1 sur cette carte, 0 empruntées.*cote encore fragile/)).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(/problème trouvé.*avant non informative, après 67 %.*Corrige/);
  });

  it("annonce le jackpot quand tout le paquet est défaussé, sans réserve sur une cote fournie", async () => {
    enregistres(eau);
    const faites = ["presence:gourde", "conservation:gourde"].flatMap((cle) =>
      Array.from({ length: 5 }, () => observation(carte(cle), false)),
    );
    vi.mocked(listerObservations).mockReturnValue(faites);
    await afficher();
    expect(screen.getByText(/Jackpot/)).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("conforme");
    expect(screen.getByRole("status")).not.toHaveTextContent("Corrige");
    expect(screen.getByText("Jetons : 10")).toBeInTheDocument();
  });

  it("oublie la comparaison si la carte de la dernière réponse n'existe plus", async () => {
    vi.mocked(listerObservations).mockReturnValue([observation(carte("presence:boussole"), false)]);
    await afficher();
    expect(screen.getByRole("status")).not.toHaveTextContent("appris");
  });

  it("affiche une cote fournie sans la déclarer fragile", async () => {
    enregistres(eau);
    const gourde = carte("presence:gourde");
    vi.mocked(listerObservations).mockReturnValue(
      Array.from({ length: 6 }, () => observation(gourde, false, "2026-01-01T00:00:00Z")),
    );
    vi.mocked(lireCarteEnMain).mockReturnValue({ numero: 1, cle: gourde.cle });
    await afficher();
    expect(screen.getByRole("article", { name: "Carte tirée" })).not.toHaveTextContent("fragile");
  });
});
