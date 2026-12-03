import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { INTERVALLE_RAFRAICHISSEMENT_QG_MS } from "@/lib/domain/qg";
import { Rafraichisseur } from "./rafraichisseur";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

describe("rafraîchissement du QG", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    refresh.mockClear();
  });
  afterEach(() => vi.useRealTimers());

  it("relit le QG à intervalle régulier, puis s'arrête au démontage", () => {
    const { unmount } = render(<Rafraichisseur />);
    vi.advanceTimersByTime(INTERVALLE_RAFRAICHISSEMENT_QG_MS - 1);
    expect(refresh).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(refresh).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(INTERVALLE_RAFRAICHISSEMENT_QG_MS);
    expect(refresh).toHaveBeenCalledTimes(2);
    unmount();
    vi.advanceTimersByTime(INTERVALLE_RAFRAICHISSEMENT_QG_MS * 3);
    expect(refresh).toHaveBeenCalledTimes(2);
  });
});
