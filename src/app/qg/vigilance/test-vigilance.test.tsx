import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DELAI_MAX_MS, DELAI_MIN_MS, ECART_MIN_GESTES_MS, FAUX_DEPARTS_MAX } from "@/lib/domain/qg";
import { envoyerTestVigilance } from "../actions";
import { TestVigilance } from "./test-vigilance";

vi.mock("../actions", () => ({ envoyerTestVigilance: vi.fn() }));

let horloge = 0;

function boutonDuTest() {
  return screen.getByRole("button", { name: /TOUCHE|Attends/ });
}

type Geste = (bouton: HTMLElement) => void;
const toucher: Geste = (bouton) => fireEvent.pointerDown(bouton);
const espace: Geste = (bouton) => fireEvent.keyDown(bouton, { key: " " });
const entree: Geste = (bouton) => fireEvent.keyDown(bouton, { key: "Enter" });

/** Attend le signal (tirage aléatoire forcé à 0 : délai minimal), puis réagit après `reactionMs`. */
function essai(reactionMs: number, geste: Geste = toucher) {
  act(() => vi.advanceTimersByTime(DELAI_MIN_MS));
  horloge += reactionMs;
  geste(boutonDuTest());
}

const PRECEDENTS = [300, 400, 440].map((tempsMedianMs, i) => ({
  date: `2026-12-03T2${i}:00:00.000Z`,
  tempsMedianMs,
  fauxDeparts: 0,
  niveau: "bonne" as const,
}));

function commencer(precedents?: typeof PRECEDENTS) {
  render(<TestVigilance precedents={precedents} />);
  fireEvent.click(screen.getByRole("button", { name: "Commencer le test" }));
}

async function passerLeTest(reactions: number[], geste: Geste = toucher, precedents?: typeof PRECEDENTS) {
  commencer(precedents);
  for (const r of reactions) essai(r, geste);
  await act(async () => {});
}

describe("test de vigilance", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    horloge = 0;
    vi.spyOn(performance, "now").mockImplementation(() => horloge);
    vi.spyOn(crypto, "getRandomValues").mockImplementation((tableau) => tableau);
    vi.mocked(envoyerTestVigilance).mockResolvedValue(true);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("mesure trois réactions, vibre au signal et envoie le résultat au QG", async () => {
    const vibrate = vi.fn();
    vi.stubGlobal("navigator", { vibrate });
    await passerLeTest([300, 420, 350]);
    expect(vibrate).toHaveBeenCalledWith(200);
    expect(envoyerTestVigilance).toHaveBeenCalledWith([300, 420, 350], 0);
    expect(screen.getByText(/Temps médian 350 ms, 0 faux départ\(s\) : vigilance bonne/)).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Résultat envoyé au QG.");
    expect(screen.getByRole("button", { name: "Refaire le test" })).toBeInTheDocument();
  });

  it("compte un faux départ quand on touche avant le signal", async () => {
    commencer();
    fireEvent.pointerDown(screen.getByRole("button", { name: "Attends… le signal va venir" }));
    expect(screen.getByRole("status")).toHaveTextContent("faux départ");
    expect(screen.getByText(/Essai 1 \/ 3/)).toBeInTheDocument();
    for (const r of [500, 550, 520]) essai(r);
    await act(async () => {});
    expect(envoyerTestVigilance).toHaveBeenCalledWith([500, 550, 520], 1);
    expect(screen.getByText(/vigilance dégradée/)).toBeInTheDocument();
  });

  it("signale un résultat refusé par le serveur", async () => {
    vi.mocked(envoyerTestVigilance).mockResolvedValue(false);
    await passerLeTest([300, 300, 300]);
    expect(screen.getByRole("status")).toHaveTextContent("refusé");
  });

  it("signale un envoi impossible", async () => {
    vi.mocked(envoyerTestVigilance).mockRejectedValue(new Error("hors ligne"));
    await passerLeTest([300, 300, 300]);
    expect(screen.getByRole("status")).toHaveTextContent("Envoi au QG impossible");
  });

  it("plafonne le compteur de faux départs pour que le serveur accepte le test", async () => {
    commencer();
    for (let i = 0; i < FAUX_DEPARTS_MAX + 10; i++) {
      horloge += ECART_MIN_GESTES_MS;
      fireEvent.pointerDown(boutonDuTest());
    }
    for (const r of [300, 300, 300]) essai(r);
    await act(async () => {});
    expect(envoyerTestVigilance).toHaveBeenCalledWith([300, 300, 300], FAUX_DEPARTS_MAX);
  });

  it("annule l'essai en cours quand l'appli passe en arrière-plan", () => {
    let visibilite: DocumentVisibilityState = "visible";
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => visibilite });
    commencer();
    fireEvent(document, new Event("visibilitychange"));
    expect(boutonDuTest()).toHaveTextContent("Attends…");
    visibilite = "hidden";
    fireEvent(document, new Event("visibilitychange"));
    expect(screen.getByRole("status")).toHaveTextContent("Test annulé");
    act(() => vi.advanceTimersByTime(DELAI_MAX_MS));
    expect(screen.queryByRole("button", { name: "TOUCHE !" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Commencer le test" })).toBeInTheDocument();
    Reflect.deleteProperty(document, "visibilityState");
  });

  it("se passe entièrement au clavier, avec Espace ou Entrée", async () => {
    await passerLeTest([310, 330], espace);
    essai(350, entree);
    await act(async () => {});
    expect(envoyerTestVigilance).toHaveBeenCalledWith([310, 330, 350], 0);
  });

  it("donne le focus au bouton de l'essai, avec un libellé et une consigne accessibles", () => {
    commencer();
    expect(boutonDuTest()).toHaveFocus();
    expect(boutonDuTest()).toHaveAccessibleDescription(/appuie sur Espace ou Entrée/);
    act(() => vi.advanceTimersByTime(DELAI_MIN_MS));
    expect(screen.getByRole("button", { name: "TOUCHE ! Appuie maintenant" })).toHaveFocus();
  });

  it("ne compte qu'une réaction quand le toucher et la touche arrivent ensemble", async () => {
    commencer();
    act(() => vi.advanceTimersByTime(DELAI_MIN_MS));
    horloge += 300;
    toucher(boutonDuTest());
    horloge += ECART_MIN_GESTES_MS - 1;
    espace(boutonDuTest());
    expect(screen.getByText(/Essai 2 \/ 3/)).toBeInTheDocument();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    for (const r of [300, 300]) essai(r);
    await act(async () => {});
    expect(envoyerTestVigilance).toHaveBeenCalledWith([300, 300, 300], 0);
  });

  it("ignore la répétition automatique d'une touche maintenue et les autres touches", () => {
    commencer();
    fireEvent.keyDown(boutonDuTest(), { key: "Enter", repeat: true });
    fireEvent.keyDown(boutonDuTest(), { key: "a" });
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    entree(boutonDuTest());
    expect(screen.getByRole("status")).toHaveTextContent("faux départ");
  });

  it("n'affiche rien d'inventé tant que le test n'a pas été passé", () => {
    render(<TestVigilance />);
    expect(screen.queryByText(/Temps médian/)).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("compare le résultat à la moyenne de l'explorateur et trace sa courbe", async () => {
    await passerLeTest([420, 456, 500], toucher, PRECEDENTS);
    expect(screen.getByText("20 % plus lent que ta moyenne de 380 ms.")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /4 derniers tests de vigilance, de 300 à 456 ms/ })).toBeInTheDocument();
  });

  it("annonce la moyenne personnelle à venir tant qu'il manque des tests", async () => {
    await passerLeTest([300, 300, 300]);
    expect(screen.getByText("Ta moyenne personnelle apparaîtra après 4 tests.")).toBeInTheDocument();
  });

  it("montre les tests déjà passés avant de commencer, ou dit que c'est le premier", () => {
    const { unmount } = render(<TestVigilance precedents={PRECEDENTS} />);
    expect(screen.getByText("Tests déjà passés : 3.")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /3 derniers tests/ })).toBeInTheDocument();
    unmount();
    render(<TestVigilance />);
    expect(screen.getByText(/Premier test/)).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("ne compte pas deux fois le nouveau test quand le serveur renvoie la liste à jour", async () => {
    const { rerender } = render(<TestVigilance precedents={PRECEDENTS} />);
    fireEvent.click(screen.getByRole("button", { name: "Commencer le test" }));
    for (const r of [420, 456, 500]) essai(r);
    await act(async () => {});
    rerender(<TestVigilance precedents={[...PRECEDENTS, { date: "2026-12-04T01:00:00.000Z", tempsMedianMs: 456, fauxDeparts: 0, niveau: "moyenne" }]} />);
    expect(screen.getByText("20 % plus lent que ta moyenne de 380 ms.")).toBeInTheDocument();
  });
});
