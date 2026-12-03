import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ECART_RELEVES_MOUVEMENT_MS } from "@/lib/domain/qg";
import { signalerMouvement } from "./actions";
import { Activite } from "./activite";

vi.mock("./actions", () => ({ signalerMouvement: vi.fn() }));

let maintenant = 0;

async function activer(capteur: unknown) {
  vi.stubGlobal("DeviceMotionEvent", capteur);
  const rendu = render(<Activite />);
  fireEvent.click(screen.getByRole("button", { name: "Activer la détection de mouvement" }));
  await act(async () => {});
  return rendu;
}

async function bouger(acceleration: { x: number; y: number; z: number } | null) {
  await act(async () => {
    window.dispatchEvent(Object.assign(new Event("devicemotion"), { acceleration }));
  });
}

describe("activité de l'explorateur", () => {
  beforeEach(() => {
    maintenant = 1_000_000;
    vi.spyOn(Date, "now").mockImplementation(() => maintenant);
    vi.mocked(signalerMouvement).mockResolvedValue(true);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("le dit clairement quand le capteur n'existe pas", async () => {
    await activer(undefined);
    expect(screen.getByRole("status")).toHaveTextContent("ne fournit pas de capteur de mouvement");
  });

  it("le dit clairement quand l'accès est refusé", async () => {
    await activer({ requestPermission: vi.fn().mockResolvedValue("denied") });
    expect(screen.getByRole("status")).toHaveTextContent("refusé");
  });

  it("traite une demande d'accès en erreur comme un refus", async () => {
    await activer({ requestPermission: vi.fn().mockRejectedValue(new Error("pas de geste")) });
    expect(screen.getByRole("status")).toHaveTextContent("refusé");
  });

  it("détecte le mouvement et n'enregistre qu'un relevé par intervalle", async () => {
    const { unmount } = await activer({ requestPermission: vi.fn().mockResolvedValue("granted") });
    expect(screen.getByRole("status")).toHaveTextContent("en attente");
    await bouger(null);
    expect(screen.getByRole("status")).toHaveTextContent("en attente");
    await bouger({ x: 3, y: 4, z: 0 });
    expect(screen.getByRole("status")).toHaveTextContent("Mouvement détecté");
    expect(signalerMouvement).toHaveBeenCalledWith(5);
    expect(screen.getByText(/transmis au QG à/)).toBeInTheDocument();
    await bouger({ x: 0.1, y: 0, z: 0 });
    expect(screen.getByRole("status")).toHaveTextContent("Aucun mouvement");
    await bouger({ x: 4, y: 0, z: 0 });
    expect(signalerMouvement).toHaveBeenCalledTimes(1);
    maintenant += ECART_RELEVES_MOUVEMENT_MS;
    await bouger({ x: 4, y: 0, z: 0 });
    expect(signalerMouvement).toHaveBeenCalledTimes(2);
    unmount();
    await bouger({ x: 9, y: 0, z: 0 });
    expect(signalerMouvement).toHaveBeenCalledTimes(2);
  });

  it("réessaie au mouvement suivant si l'envoi échoue", async () => {
    vi.mocked(signalerMouvement).mockRejectedValueOnce(new Error("hors ligne"));
    await activer(class {});
    await bouger({ x: 3, y: 0, z: 0 });
    expect(screen.getByText(/non transmis au QG/)).toBeInTheDocument();
    await bouger({ x: 3, y: 0, z: 0 });
    expect(signalerMouvement).toHaveBeenCalledTimes(2);
  });
});
