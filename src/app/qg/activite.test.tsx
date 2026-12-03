import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DELAI_PREMIERE_MESURE_MS, DELAI_REESSAI_MOUVEMENT_MS, ECART_RELEVES_MOUVEMENT_MS, INTENSITE_MAX } from "@/lib/domain/qg";
import { signalerMouvement } from "./actions";
import { Activite } from "./activite";

vi.mock("./actions", () => ({ signalerMouvement: vi.fn() }));

type Vecteur = { x: number | null; y: number | null; z: number | null } | null;

async function activer(capteur: unknown) {
  vi.stubGlobal("DeviceMotionEvent", capteur);
  const rendu = render(<Activite />);
  fireEvent.click(screen.getByRole("button", { name: "Activer la détection de mouvement" }));
  await act(async () => {});
  return rendu;
}

async function bouger(acceleration: Vecteur, accelerationIncludingGravity: Vecteur = null) {
  await act(async () => {
    window.dispatchEvent(Object.assign(new Event("devicemotion"), { acceleration, accelerationIncludingGravity }));
  });
}

async function patienter(ms: number) {
  await act(async () => {
    vi.advanceTimersByTime(ms);
  });
}

function statut() {
  return screen.getByRole("status");
}

describe("activité de l'explorateur", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    vi.setSystemTime(new Date("2026-12-03T22:00:00Z"));
    vi.mocked(signalerMouvement).mockReset();
    vi.mocked(signalerMouvement).mockResolvedValue(true);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("le dit clairement quand le capteur n'existe pas", async () => {
    await activer(undefined);
    expect(statut()).toHaveTextContent("ne fournit pas de mesure de mouvement");
  });

  it("le dit clairement quand l'accès est refusé", async () => {
    await activer({ requestPermission: vi.fn().mockResolvedValue("denied") });
    expect(statut()).toHaveTextContent("refusé");
  });

  it("traite une demande d'accès en erreur comme un refus", async () => {
    await activer({ requestPermission: vi.fn().mockRejectedValue(new Error("pas de geste")) });
    expect(statut()).toHaveTextContent("refusé");
  });

  it("déclare le capteur indisponible s'il ne donne aucune mesure exploitable", async () => {
    await activer(class {});
    await bouger(null);
    expect(statut()).toHaveTextContent("en attente");
    await patienter(DELAI_PREMIERE_MESURE_MS);
    expect(statut()).toHaveTextContent("ne fournit pas de mesure de mouvement");
  });

  it("détecte le mouvement et n'enregistre qu'un relevé par intervalle", async () => {
    const { unmount } = await activer({ requestPermission: vi.fn().mockResolvedValue("granted") });
    await bouger({ x: 3, y: 4, z: 0 });
    expect(statut()).toHaveTextContent("Mouvement détecté");
    expect(signalerMouvement).toHaveBeenCalledWith(5);
    expect(screen.getByText(/transmis au QG à \d\d:\d\d/)).toBeInTheDocument();
    await patienter(DELAI_PREMIERE_MESURE_MS);
    await bouger({ x: 0.1, y: 0, z: 0 });
    expect(statut()).toHaveTextContent("Aucun mouvement");
    await bouger({ x: 4, y: 0, z: 0 });
    expect(signalerMouvement).toHaveBeenCalledTimes(1);
    await patienter(ECART_RELEVES_MOUVEMENT_MS);
    await bouger({ x: 4, y: 0, z: 0 });
    expect(signalerMouvement).toHaveBeenCalledTimes(2);
    unmount();
    await patienter(ECART_RELEVES_MOUVEMENT_MS);
    await bouger({ x: 9, y: 0, z: 0 });
    expect(signalerMouvement).toHaveBeenCalledTimes(2);
  });

  it("se sert de l'accélération totale quand l'accélération pure manque", async () => {
    await activer(class {});
    await bouger(null, { x: 0, y: 0, z: 9.81 + 3 });
    expect(statut()).toHaveTextContent("Mouvement détecté");
    expect(signalerMouvement).toHaveBeenCalledWith(3);
  });

  it("transmet une chute violente telle quelle, le serveur la plafonne", async () => {
    await activer(class {});
    await bouger({ x: INTENSITE_MAX * 2, y: 0, z: 0 });
    expect(signalerMouvement).toHaveBeenCalledWith(INTENSITE_MAX * 2);
  });

  it("hors réseau, attend le délai de réessai au lieu d'envoyer à chaque mesure", async () => {
    vi.mocked(signalerMouvement).mockRejectedValueOnce(new Error("hors ligne")).mockResolvedValueOnce(false);
    await activer(class {});
    await bouger({ x: 3, y: 0, z: 0 });
    expect(screen.getByText(/non transmis au QG/)).toBeInTheDocument();
    for (let i = 0; i < 20; i++) await bouger({ x: 3, y: 0, z: 0 });
    expect(signalerMouvement).toHaveBeenCalledTimes(1);
    await patienter(DELAI_REESSAI_MOUVEMENT_MS);
    await bouger({ x: 3, y: 0, z: 0 });
    expect(signalerMouvement).toHaveBeenCalledTimes(2);
    expect(screen.getByText(/non transmis au QG/)).toBeInTheDocument();
  });
});
