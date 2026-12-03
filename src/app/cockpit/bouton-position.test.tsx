import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BoutonPosition } from "./bouton-position";

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));

const ICI = { getCurrentPosition: (ok: (p: unknown) => void) => ok({ coords: { latitude: -24.71, longitude: 15.43 } }) };

function cliquer(geolocation: unknown, destination?: string) {
  vi.stubGlobal("navigator", { geolocation });
  render(<BoutonPosition destination={destination} />);
  fireEvent.click(screen.getByRole("button", { name: "Me localiser" }));
}

describe("bouton de position", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    replace.mockClear();
  });

  it("ouvre le cockpit à la position du téléphone par défaut", () => {
    cliquer(ICI);
    expect(replace).toHaveBeenCalledWith("/cockpit?lat=-24.7100&lon=15.4300");
  });

  it("ouvre la page demandée à la position du téléphone", () => {
    cliquer(ICI, "/sante");
    expect(replace).toHaveBeenCalledWith("/sante?lat=-24.7100&lon=15.4300");
  });

  it("propose la saisie si la position est refusée", () => {
    cliquer({ getCurrentPosition: (_ok: unknown, ko: () => void) => ko() });
    expect(screen.getByRole("status")).toHaveTextContent("refusée");
  });

  it("propose la saisie sans géolocalisation", () => {
    cliquer(undefined);
    expect(screen.getByRole("status")).toHaveTextContent("indisponible");
  });
});
