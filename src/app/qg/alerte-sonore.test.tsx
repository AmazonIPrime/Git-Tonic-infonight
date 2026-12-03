import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DUREE_BIP_S,
  FREQUENCE_BIP_HZ,
  INTERVALLE_RAFRAICHISSEMENT_QG_MS,
  MOTIF_VIBRATION_ALERTE,
  type Statut,
} from "@/lib/domain/qg";
import { AlerteSonore, CLE_ALERTES_SONORES } from "./alerte-sonore";

const oscillateur = { type: "", frequency: { value: 0 }, connect: vi.fn((n: unknown) => n), start: vi.fn(), stop: vi.fn() };
const volume = { gain: { value: 0 }, connect: vi.fn((n: unknown) => n) };
let contextes: FauxContexte[] = [];

/** AudioContext factice : suspendu jusqu'à resume(), comme dans un navigateur sans geste de l'utilisateur. */
class FauxContexte {
  state = "suspended";
  currentTime = 2;
  destination = { nom: "haut-parleur" };
  resume = vi.fn(async () => {
    this.state = "running";
  });
  close = vi.fn(async () => {});
  createOscillator = vi.fn(() => oscillateur);
  createGain = vi.fn(() => volume);
  constructor() {
    contextes.push(this);
  }
}

const vibrate = vi.fn();

function afficher(statut: Statut) {
  const rendu = render(<AlerteSonore statut={statut} />);
  /** Rafraîchissement périodique du QG : le serveur renvoie le statut du moment. */
  return async (suivant: Statut) => {
    act(() => vi.advanceTimersByTime(INTERVALLE_RAFRAICHISSEMENT_QG_MS));
    await act(async () => rendu.rerender(<AlerteSonore statut={suivant} />));
  };
}

async function cliquer(nom: string) {
  await act(async () => fireEvent.click(screen.getByRole("button", { name: nom })));
}

function message() {
  return screen.getByRole("status");
}

describe("alerte sonore du QG", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    contextes = [];
    vi.stubGlobal("AudioContext", FauxContexte);
    vi.stubGlobal("navigator", { vibrate });
  });
  afterEach(() => {
    localStorage.clear();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it("est désactivée par défaut : vibre au passage en ALERTE, sans son", async () => {
    const rafraichir = afficher("ok");
    expect(message()).toHaveTextContent("Alertes sonores désactivées.");
    await rafraichir("alerte");
    expect(vibrate).toHaveBeenCalledExactlyOnceWith(MOTIF_VIBRATION_ALERTE);
    expect(contextes).toHaveLength(0);
  });

  it("s'active d'un geste, mémorise le choix et joue un bip de contrôle", async () => {
    afficher("ok");
    await cliquer("Activer les alertes sonores");
    expect(localStorage.getItem(CLE_ALERTES_SONORES)).toBe("oui");
    expect(contextes[0].resume).toHaveBeenCalled();
    expect(oscillateur.frequency.value).toBe(FREQUENCE_BIP_HZ);
    expect(oscillateur.connect).toHaveBeenCalledWith(volume);
    expect(volume.connect).toHaveBeenCalledWith(contextes[0].destination);
    expect(oscillateur.start).toHaveBeenCalledWith(2);
    expect(oscillateur.stop).toHaveBeenCalledWith(2 + DUREE_BIP_S);
    expect(message()).toHaveTextContent("un bip retentit quand le QG passe en ALERTE");
    expect(screen.getByRole("button", { name: "Couper le son" })).toBeInTheDocument();
  });

  it("bipe et vibre une seule fois par passage en ALERTE, pas à chaque rafraîchissement", async () => {
    const rafraichir = afficher("surveiller");
    await cliquer("Activer les alertes sonores");
    oscillateur.start.mockClear();
    await rafraichir("alerte");
    await rafraichir("alerte");
    await rafraichir("alerte");
    expect(oscillateur.start).toHaveBeenCalledOnce();
    expect(vibrate).toHaveBeenCalledOnce();
    await rafraichir("ok");
    await rafraichir("alerte");
    expect(oscillateur.start).toHaveBeenCalledTimes(2);
    expect(vibrate).toHaveBeenCalledTimes(2);
  });

  it("ne sonne pas à l'ouverture d'une page déjà en ALERTE", async () => {
    localStorage.setItem(CLE_ALERTES_SONORES, "oui");
    const rafraichir = afficher("alerte");
    await rafraichir("alerte");
    expect(oscillateur.start).not.toHaveBeenCalled();
    expect(vibrate).not.toHaveBeenCalled();
  });

  it("retrouve le choix après un rechargement et attend un geste pour débloquer le son", async () => {
    localStorage.setItem(CLE_ALERTES_SONORES, "oui");
    afficher("ok");
    expect(message()).toHaveTextContent("touche l'écran une fois");
    await act(async () => fireEvent.pointerDown(document.body));
    expect(contextes[0].resume).toHaveBeenCalled();
    expect(message()).toHaveTextContent("un bip retentit");
  });

  it("coupe le son, la vibration et oublie le choix", async () => {
    afficher("ok");
    await cliquer("Activer les alertes sonores");
    await cliquer("Couper le son");
    expect(oscillateur.stop).toHaveBeenCalledTimes(2);
    expect(vibrate).toHaveBeenCalledWith(0);
    expect(contextes[0].close).toHaveBeenCalled();
    expect(localStorage.getItem(CLE_ALERTES_SONORES)).toBeNull();
    expect(message()).toHaveTextContent("Alertes sonores désactivées.");
  });

  it("se rabat sur webkitAudioContext (Safari ancien)", async () => {
    vi.stubGlobal("AudioContext", undefined);
    vi.stubGlobal("webkitAudioContext", FauxContexte);
    afficher("ok");
    await cliquer("Activer les alertes sonores");
    expect(contextes).toHaveLength(1);
    expect(message()).toHaveTextContent("un bip retentit");
  });

  it("prévient quand le navigateur ne sait pas jouer de son", async () => {
    vi.stubGlobal("AudioContext", undefined);
    vi.stubGlobal("navigator", {});
    const rafraichir = afficher("ok");
    await cliquer("Activer les alertes sonores");
    expect(message()).toHaveTextContent("seule la vibration préviendra");
    await rafraichir("alerte");
    expect(contextes).toHaveLength(0);
  });

  it("garde le choix pour la page quand le stockage est refusé (navigation privée)", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("stockage refusé");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("stockage refusé");
    });
    afficher("ok");
    await cliquer("Activer les alertes sonores");
    expect(message()).toHaveTextContent("un bip retentit");
  });
});
