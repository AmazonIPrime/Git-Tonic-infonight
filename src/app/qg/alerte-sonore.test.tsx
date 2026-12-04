import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DUREE_BIP_S, FREQUENCE_BIP_HZ, MOTIF_VIBRATION_ALERTE, RAPPEL_ALERTE_MS } from "@/lib/domain/qg";
import { INTERVALLE_ETAT_QG_MS } from "@/lib/domain/qg-contrat";
import { AlerteSonore, CLE_ALERTES_SONORES, planifierSonnerieQg } from "./alerte-sonore";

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

/** Clés des alertes non prises en charge ; liste vide = rien à prendre en charge. */
function afficher(cles: string[]) {
  const rendu = render(<AlerteSonore alerteNonAcquittee={cles.length > 0} cles={cles} />);
  /** Rafraîchissement périodique du QG : le serveur renvoie les alertes du moment. */
  return async (suivantes: string[], apresMs = INTERVALLE_ETAT_QG_MS) => {
    act(() => vi.advanceTimersByTime(apresMs));
    await act(async () => rendu.rerender(<AlerteSonore alerteNonAcquittee={suivantes.length > 0} cles={suivantes} />));
  };
}

const INACTIVITE = "inactivite:2026-12-04T01:00:00.000Z";
const SOS = "sos:12";

async function cliquer(nom: string) {
  await act(async () => fireEvent.click(screen.getByRole("button", { name: nom })));
}

function message() {
  return screen.getByRole("status");
}

async function geste(evenement: "click" | "keyDown" | "pointerDown" = "click") {
  await act(async () => fireEvent[evenement](document.body, { key: "Enter" }));
}

const BLOQUE = "le navigateur attend un geste : touche l'écran une fois";
const ACTIF = "un bip à chaque nouvelle alerte";

describe("plan de sonnerie du QG", () => {
  it("se tait sans alerte non prise en charge", () => {
    expect(planifierSonnerieQg(null, [])).toEqual({ immediate: false, rappelMs: null });
    expect(planifierSonnerieQg([SOS], [])).toEqual({ immediate: false, rappelMs: null });
  });

  it("attend le premier rappel à l'ouverture, sonne tout de suite pour une alerte nouvelle", () => {
    expect(planifierSonnerieQg(null, [SOS])).toEqual({ immediate: false, rappelMs: RAPPEL_ALERTE_MS });
    expect(planifierSonnerieQg([], [SOS])).toEqual({ immediate: true, rappelMs: RAPPEL_ALERTE_MS });
    expect(planifierSonnerieQg([INACTIVITE], [INACTIVITE, SOS])).toEqual({ immediate: true, rappelMs: RAPPEL_ALERTE_MS });
    expect(planifierSonnerieQg([INACTIVITE, SOS], [SOS])).toEqual({ immediate: false, rappelMs: RAPPEL_ALERTE_MS });
  });
});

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

  it("est coupée par défaut : vibre à une nouvelle alerte, sans son", async () => {
    const rafraichir = afficher([]);
    expect(message()).toHaveTextContent("Son du QG coupé");
    await rafraichir([SOS]);
    expect(vibrate).toHaveBeenCalledExactlyOnceWith(MOTIF_VIBRATION_ALERTE);
    expect(contextes).toHaveLength(0);
  });

  it("s'active d'un geste, mémorise le choix et joue un bip de contrôle", async () => {
    afficher([]);
    await cliquer("Activer le son du QG");
    expect(localStorage.getItem(CLE_ALERTES_SONORES)).toBe("oui");
    expect(contextes[0].resume).toHaveBeenCalled();
    expect(oscillateur.frequency.value).toBe(FREQUENCE_BIP_HZ);
    expect(oscillateur.connect).toHaveBeenCalledWith(volume);
    expect(volume.connect).toHaveBeenCalledWith(contextes[0].destination);
    expect(oscillateur.start).toHaveBeenCalledWith(2);
    expect(oscillateur.stop).toHaveBeenCalledWith(2 + DUREE_BIP_S);
    expect(message()).toHaveTextContent(ACTIF);
    expect(screen.getByRole("button", { name: "Couper le son" })).toBeInTheDocument();
  });

  it("bipe à une nouvelle alerte, puis toutes les 10 s, sans repartir à chaque rafraîchissement", async () => {
    const rafraichir = afficher([]);
    await cliquer("Activer le son du QG");
    oscillateur.start.mockClear();
    await rafraichir([SOS]);
    expect(oscillateur.start).toHaveBeenCalledOnce();
    expect(vibrate).toHaveBeenCalledExactlyOnceWith(MOTIF_VIBRATION_ALERTE);
    await rafraichir([SOS], RAPPEL_ALERTE_MS / 2);
    expect(oscillateur.start).toHaveBeenCalledOnce();
    act(() => vi.advanceTimersByTime(RAPPEL_ALERTE_MS / 2));
    expect(oscillateur.start).toHaveBeenCalledTimes(2);
    act(() => vi.advanceTimersByTime(RAPPEL_ALERTE_MS));
    expect(oscillateur.start).toHaveBeenCalledTimes(3);
    expect(vibrate).toHaveBeenCalledTimes(3);
  });

  it("sonne tout de suite pour un SOS arrivé pendant une alerte pas encore prise en charge", async () => {
    const rafraichir = afficher([INACTIVITE]);
    await rafraichir([INACTIVITE, SOS], 1000);
    expect(vibrate).toHaveBeenCalledExactlyOnceWith(MOTIF_VIBRATION_ALERTE);
  });

  it("se tait dès que tout est pris en charge, et l'ordre des clés ne compte pas", async () => {
    const rafraichir = afficher([]);
    await cliquer("Activer le son du QG");
    await rafraichir([SOS, INACTIVITE]);
    vibrate.mockClear();
    await rafraichir([INACTIVITE, SOS], 1000);
    expect(vibrate).not.toHaveBeenCalled();
    oscillateur.stop.mockClear();
    await rafraichir([], 1000);
    expect(oscillateur.stop).toHaveBeenCalledOnce();
    expect(vibrate).toHaveBeenLastCalledWith(0);
    vibrate.mockClear();
    act(() => vi.advanceTimersByTime(RAPPEL_ALERTE_MS * 3));
    expect(vibrate).not.toHaveBeenCalled();
  });

  it("ne sonne pas dès l'ouverture d'une page déjà en alerte, mais au premier rappel", async () => {
    localStorage.setItem(CLE_ALERTES_SONORES, "oui");
    afficher([SOS]);
    act(() => vi.advanceTimersByTime(RAPPEL_ALERTE_MS - 1));
    expect(vibrate).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(vibrate).toHaveBeenCalledOnce();
  });

  it("ignore les clés quand aucune alerte n'attend de prise en charge", () => {
    render(<AlerteSonore alerteNonAcquittee={false} cles={[SOS]} />);
    act(() => vi.advanceTimersByTime(RAPPEL_ALERTE_MS * 2));
    expect(vibrate).not.toHaveBeenCalledWith(MOTIF_VIBRATION_ALERTE);
  });

  it("retrouve le choix après un rechargement et attend un geste valable pour débloquer le son", async () => {
    localStorage.setItem(CLE_ALERTES_SONORES, "oui");
    afficher([]);
    expect(message()).toHaveTextContent(BLOQUE);
    await geste("pointerDown");
    expect(contextes).toHaveLength(0);
    await geste("click");
    expect(contextes[0].resume).toHaveBeenCalled();
    expect(message()).toHaveTextContent(ACTIF);
  });

  it("se débloque aussi au clavier", async () => {
    localStorage.setItem(CLE_ALERTES_SONORES, "oui");
    afficher([]);
    await geste("keyDown");
    expect(message()).toHaveTextContent(ACTIF);
  });

  it("continue d'écouter les gestes tant que le navigateur refuse le son, puis arrête", async () => {
    localStorage.setItem(CLE_ALERTES_SONORES, "oui");
    afficher([]);
    autorisation = "non";
    await geste();
    autorisation = "erreur";
    await geste();
    expect(message()).toHaveTextContent(BLOQUE);
    autorisation = "oui";
    await geste();
    expect(message()).toHaveTextContent(ACTIF);
    await geste();
    expect(contextes[0].resume).toHaveBeenCalledTimes(3);
  });

  it("repasse en bloqué quand le navigateur suspend le son, et se réarme au geste suivant", async () => {
    const rafraichir = afficher([]);
    await cliquer("Activer le son du QG");
    act(() => contextes[0].changer("suspended"));
    expect(message()).toHaveTextContent(BLOQUE);
    oscillateur.start.mockClear();
    await rafraichir([SOS]);
    expect(oscillateur.start).not.toHaveBeenCalled();
    await geste();
    expect(message()).toHaveTextContent(ACTIF);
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
    afficher([]);
    await cliquer("Activer le son du QG");
    expect(message()).toHaveTextContent(BLOQUE);
  });

  it("ferme l'AudioContext quand la page est quittée", async () => {
    afficher([]);
    await cliquer("Activer le son du QG");
    cleanup();
    expect(contextes[0].close).toHaveBeenCalled();
  });

  it("coupe le son, la vibration et oublie le choix", async () => {
    afficher([]);
    await cliquer("Activer le son du QG");
    await cliquer("Couper le son");
    expect(oscillateur.stop).toHaveBeenCalled();
    expect(vibrate).toHaveBeenCalledWith(0);
    expect(contextes[0].close).toHaveBeenCalled();
    expect(localStorage.getItem(CLE_ALERTES_SONORES)).toBeNull();
    expect(message()).toHaveTextContent("Son du QG coupé");
  });

  it("se rabat sur webkitAudioContext (Safari ancien)", async () => {
    vi.stubGlobal("AudioContext", undefined);
    vi.stubGlobal("webkitAudioContext", FauxContexte);
    afficher([]);
    await cliquer("Activer le son du QG");
    expect(contextes).toHaveLength(1);
    expect(message()).toHaveTextContent(ACTIF);
  });

  it("prévient quand le navigateur ne sait pas jouer de son", async () => {
    vi.stubGlobal("AudioContext", undefined);
    vi.stubGlobal("navigator", {});
    const rafraichir = afficher([]);
    await cliquer("Activer le son du QG");
    expect(message()).toHaveTextContent("surveille l'écran");
    await rafraichir([SOS]);
    expect(contextes).toHaveLength(0);
  });

  it("garde le choix pour la page quand le stockage est refusé (navigation privée)", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("stockage refusé");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("stockage refusé");
    });
    afficher([]);
    await cliquer("Activer le son du QG");
    expect(message()).toHaveTextContent(ACTIF);
  });
});
