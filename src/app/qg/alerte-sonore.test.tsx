import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DUREE_BIP_S,
  FREQUENCE_BIP_HZ,
  INTERVALLE_RAFRAICHISSEMENT_QG_MS,
  MOTIF_VIBRATION_ALERTE,
  RAPPEL_ALERTE_MS,
  type Statut,
} from "@/lib/domain/qg";
import { AlerteSonore, CLE_ALERTES_SONORES } from "./alerte-sonore";

const oscillateur = { type: "", frequency: { value: 0 }, connect: vi.fn((n: unknown) => n), start: vi.fn(), stop: vi.fn() };
const volume = { gain: { value: 0 }, connect: vi.fn((n: unknown) => n) };
let contextes: FauxContexte[] = [];
/** Réponse du navigateur à resume() : autorisé, laissé suspendu (pas de geste valable) ou rejeté. */
let autorisation: "oui" | "non" | "erreur" = "oui";

/** AudioContext factice : suspendu jusqu'à un resume() autorisé, comme dans un navigateur. */
class FauxContexte {
  state: AudioContextState = "suspended";
  onstatechange: (() => void) | null = null;
  currentTime = 2;
  destination = { nom: "haut-parleur" };
  resume = vi.fn(async () => {
    if (autorisation === "erreur") throw new Error("refusé");
    if (autorisation === "oui") this.changer("running");
  });
  close = vi.fn(async () => this.changer("closed"));
  createOscillator = vi.fn(() => oscillateur);
  createGain = vi.fn(() => volume);
  constructor() {
    contextes.push(this);
  }
  /** iOS suspend le contexte quand l'écran se verrouille ou que l'appli passe en arrière-plan. */
  changer(etat: AudioContextState) {
    this.state = etat;
    this.onstatechange?.();
  }
}

const vibrate = vi.fn();

function afficher(statut: Statut) {
  const rendu = render(<AlerteSonore statut={statut} />);
  /** Rafraîchissement périodique du QG : le serveur renvoie le statut du moment. */
  return async (suivant: Statut, apresMs = INTERVALLE_RAFRAICHISSEMENT_QG_MS) => {
    act(() => vi.advanceTimersByTime(apresMs));
    await act(async () => rendu.rerender(<AlerteSonore statut={suivant} />));
  };
}

async function cliquer(nom: string) {
  await act(async () => fireEvent.click(screen.getByRole("button", { name: nom })));
}

function message() {
  return screen.getByRole("status");
}

async function geste(evenement: "click" | "keyDown" | "pointerDown" = "click") {
  await act(async () => fireEvent[evenement](document.body, { key: "Enter" }));
}

const BLOQUE = "touche l'écran une fois, sinon le téléphone ne pourra ni sonner ni vibrer";

describe("alerte sonore du QG", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    contextes = [];
    autorisation = "oui";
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

  it("bipe et vibre au passage en ALERTE, puis toutes les 10 s, sans repartir à chaque rafraîchissement", async () => {
    const rafraichir = afficher("surveiller");
    await cliquer("Activer les alertes sonores");
    oscillateur.start.mockClear();
    await rafraichir("alerte");
    expect(oscillateur.start).toHaveBeenCalledOnce();
    expect(vibrate).toHaveBeenCalledExactlyOnceWith(MOTIF_VIBRATION_ALERTE);
    await rafraichir("alerte", RAPPEL_ALERTE_MS / 2);
    expect(oscillateur.start).toHaveBeenCalledOnce();
    act(() => vi.advanceTimersByTime(RAPPEL_ALERTE_MS / 2));
    expect(oscillateur.start).toHaveBeenCalledTimes(2);
    act(() => vi.advanceTimersByTime(RAPPEL_ALERTE_MS));
    expect(oscillateur.start).toHaveBeenCalledTimes(3);
    expect(vibrate).toHaveBeenCalledTimes(3);
  });

  it("se tait quand l'opérateur touche « Alerte vue », pour cette alerte seulement", async () => {
    const rafraichir = afficher("ok");
    await cliquer("Activer les alertes sonores");
    await rafraichir("alerte");
    oscillateur.stop.mockClear();
    await cliquer("Alerte vue");
    expect(oscillateur.stop).toHaveBeenCalledOnce();
    expect(vibrate).toHaveBeenLastCalledWith(0);
    expect(screen.queryByRole("button", { name: "Alerte vue" })).not.toBeInTheDocument();
    oscillateur.start.mockClear();
    vibrate.mockClear();
    await rafraichir("alerte");
    expect(oscillateur.start).not.toHaveBeenCalled();
    expect(vibrate).not.toHaveBeenCalled();
    await rafraichir("ok");
    expect(screen.queryByRole("button", { name: "Alerte vue" })).not.toBeInTheDocument();
    await rafraichir("alerte");
    expect(oscillateur.start).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "Alerte vue" })).toBeInTheDocument();
  });

  it("ne sonne pas dès l'ouverture d'une page déjà en ALERTE, mais au premier rappel", async () => {
    localStorage.setItem(CLE_ALERTES_SONORES, "oui");
    afficher("alerte");
    act(() => vi.advanceTimersByTime(RAPPEL_ALERTE_MS - 1));
    expect(vibrate).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(vibrate).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "Alerte vue" })).toBeInTheDocument();
  });

  it("arrête les rappels quand l'alerte se termine", async () => {
    const rafraichir = afficher("ok");
    await rafraichir("alerte");
    await rafraichir("ok", RAPPEL_ALERTE_MS / 2);
    vibrate.mockClear();
    act(() => vi.advanceTimersByTime(RAPPEL_ALERTE_MS * 3));
    expect(vibrate).not.toHaveBeenCalled();
  });

  it("retrouve le choix après un rechargement et attend un geste valable sur téléphone pour débloquer le son", async () => {
    localStorage.setItem(CLE_ALERTES_SONORES, "oui");
    afficher("ok");
    expect(message()).toHaveTextContent(BLOQUE);
    await geste("pointerDown");
    expect(contextes).toHaveLength(0);
    await geste("click");
    expect(contextes[0].resume).toHaveBeenCalled();
    expect(message()).toHaveTextContent("un bip retentit");
  });

  it("se débloque aussi au clavier", async () => {
    localStorage.setItem(CLE_ALERTES_SONORES, "oui");
    afficher("ok");
    await geste("keyDown");
    expect(message()).toHaveTextContent("un bip retentit");
  });

  it("continue d'écouter les gestes tant que le navigateur refuse le son, puis arrête", async () => {
    localStorage.setItem(CLE_ALERTES_SONORES, "oui");
    afficher("ok");
    autorisation = "non";
    await geste();
    autorisation = "erreur";
    await geste();
    expect(message()).toHaveTextContent(BLOQUE);
    autorisation = "oui";
    await geste();
    expect(message()).toHaveTextContent("un bip retentit");
    await geste();
    expect(contextes[0].resume).toHaveBeenCalledTimes(3);
  });

  it("repasse en bloqué quand le téléphone suspend le son, et se réarme au geste suivant", async () => {
    const rafraichir = afficher("ok");
    await cliquer("Activer les alertes sonores");
    act(() => contextes[0].changer("suspended"));
    expect(message()).toHaveTextContent(BLOQUE);
    oscillateur.start.mockClear();
    await rafraichir("alerte");
    expect(oscillateur.start).not.toHaveBeenCalled();
    await geste();
    expect(message()).toHaveTextContent("un bip retentit");
  });

  it("reste juste quand la création de l'AudioContext échoue", async () => {
    vi.stubGlobal(
      "AudioContext",
      class {
        constructor() {
          throw new Error("trop de contextes audio");
        }
      },
    );
    afficher("ok");
    await cliquer("Activer les alertes sonores");
    expect(message()).toHaveTextContent(BLOQUE);
  });

  it("ferme l'AudioContext quand la page est quittée", async () => {
    afficher("ok");
    await cliquer("Activer les alertes sonores");
    cleanup();
    expect(contextes[0].close).toHaveBeenCalled();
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
