import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DELAI_MIN_MS } from "@/lib/domain/qg";
import { envoyerTestVigilance } from "./actions";
import { TestVigilance } from "./test-vigilance";

vi.mock("./actions", () => ({ envoyerTestVigilance: vi.fn() }));

let horloge = 0;

function boutonDuTest() {
  return screen.getByRole("button", { name: /TOUCHE|Attends/ });
}

/** Attend le signal (tirage aléatoire forcé à 0 : délai minimal), puis touche après `reactionMs`. */
function essai(reactionMs: number) {
  act(() => vi.advanceTimersByTime(DELAI_MIN_MS));
  horloge += reactionMs;
  fireEvent.pointerDown(boutonDuTest());
}

async function passerLeTest(reactions: number[]) {
  render(<TestVigilance />);
  fireEvent.click(screen.getByRole("button", { name: "Commencer le test" }));
  for (const r of reactions) essai(r);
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
    render(<TestVigilance />);
    fireEvent.click(screen.getByRole("button", { name: "Commencer le test" }));
    fireEvent.pointerDown(screen.getByRole("button", { name: "Attends…" }));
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

  it("n'affiche rien d'inventé tant que le test n'a pas été passé", () => {
    render(<TestVigilance />);
    expect(screen.queryByText(/Temps médian/)).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });
});
