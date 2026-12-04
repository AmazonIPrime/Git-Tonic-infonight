import { fireEvent, render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { gesteAbouti, useGeste } from "./geste";

beforeAll(() => {
  // jsdom n'implémente pas la capture du pointeur.
  HTMLElement.prototype.setPointerCapture = vi.fn();
});

describe("gesteAbouti", () => {
  it("accepte un geste long, ou court mais vif, et refuse un frémissement", () => {
    expect(gesteAbouti(60, 0, 56)).toBe(true);
    expect(gesteAbouti(30, 0.8, 56)).toBe(true);
    expect(gesteAbouti(30, 0.1, 56)).toBe(false);
    expect(gesteAbouti(8, 2, 56)).toBe(false);
    expect(gesteAbouti(-40, 0, 56)).toBe(false);
  });
});

const rappels = { reconnait: vi.fn(), suivi: vi.fn(), fin: vi.fn(), annule: vi.fn() };

function Zone() {
  const { poignees, unGesteVientDeFinir } = useGeste(rappels);
  return (
    <button type="button" data-testid="zone" onClick={() => rappels.suivi(-1, -1, unGesteVientDeFinir())} {...poignees}>
      zone
    </button>
  );
}

const poser = (x: number, y: number, id = 1) => fireEvent.pointerDown(screen.getByTestId("zone"), { clientX: x, clientY: y, pointerId: id, button: 0 });
const bouger = (x: number, y: number, id = 1) => fireEvent.pointerMove(screen.getByTestId("zone"), { clientX: x, clientY: y, pointerId: id });
const lever = (x: number, y: number, id = 1) => fireEvent.pointerUp(screen.getByTestId("zone"), { clientX: x, clientY: y, pointerId: id });

describe("useGeste", () => {
  it("reconnaît un geste après l'amorce, le suit puis rend l'écart final", () => {
    vi.clearAllMocks();
    rappels.reconnait.mockReturnValue(true);
    render(<Zone />);
    poser(100, 100);
    bouger(102, 103);
    expect(rappels.reconnait).not.toHaveBeenCalled();
    bouger(100, 160);
    expect(rappels.reconnait).toHaveBeenCalledWith(0, 60);
    expect(rappels.suivi).toHaveBeenCalledWith(0, 60);
    bouger(100, 180);
    expect(rappels.suivi).toHaveBeenLastCalledWith(0, 80);
    lever(100, 190);
    expect(rappels.fin).toHaveBeenCalledWith(0, 90, expect.any(Number), expect.any(Number));
    expect(HTMLElement.prototype.setPointerCapture).toHaveBeenCalledWith(1);
  });

  it("laisse passer un geste qui n'est pas pour lui, sans rien rendre", () => {
    vi.clearAllMocks();
    rappels.reconnait.mockReturnValue(false);
    render(<Zone />);
    poser(100, 100);
    bouger(100, 160);
    bouger(100, 200);
    lever(100, 200);
    expect(rappels.reconnait).toHaveBeenCalledTimes(1);
    expect(rappels.suivi).not.toHaveBeenCalled();
    expect(rappels.fin).not.toHaveBeenCalled();
  });

  it("annonce l'interruption du système et ignore les autres doigts, le bouton secondaire et un second départ", () => {
    vi.clearAllMocks();
    rappels.reconnait.mockReturnValue(true);
    render(<Zone />);
    fireEvent.pointerDown(screen.getByTestId("zone"), { clientX: 0, clientY: 0, pointerId: 1, button: 2 });
    bouger(0, 50);
    expect(rappels.reconnait).not.toHaveBeenCalled();
    poser(0, 0);
    poser(0, 0, 2);
    bouger(0, 50, 2);
    expect(rappels.reconnait).not.toHaveBeenCalled();
    bouger(0, 50);
    lever(0, 50, 2);
    expect(rappels.fin).not.toHaveBeenCalled();
    fireEvent.pointerCancel(screen.getByTestId("zone"), { pointerId: 2 });
    expect(rappels.annule).not.toHaveBeenCalled();
    fireEvent.pointerCancel(screen.getByTestId("zone"), { pointerId: 1 });
    expect(rappels.annule).toHaveBeenCalledTimes(1);
  });

  it("n'annonce pas l'annulation d'un geste jamais reconnu", () => {
    vi.clearAllMocks();
    render(<Zone />);
    poser(0, 0);
    fireEvent.pointerCancel(screen.getByTestId("zone"), { pointerId: 1 });
    expect(rappels.annule).not.toHaveBeenCalled();
  });

  it("signale une seule fois le clic qui suit un geste, pas celui d'un simple toucher", () => {
    vi.clearAllMocks();
    rappels.reconnait.mockReturnValue(true);
    render(<Zone />);
    poser(0, 0);
    lever(0, 0);
    fireEvent.click(screen.getByTestId("zone"));
    expect(rappels.suivi).toHaveBeenLastCalledWith(-1, -1, false);
    poser(0, 0);
    bouger(0, 40);
    lever(0, 40);
    fireEvent.click(screen.getByTestId("zone"));
    expect(rappels.suivi).toHaveBeenLastCalledWith(-1, -1, true);
    fireEvent.click(screen.getByTestId("zone"));
    expect(rappels.suivi).toHaveBeenLastCalledWith(-1, -1, false);
  });
});
