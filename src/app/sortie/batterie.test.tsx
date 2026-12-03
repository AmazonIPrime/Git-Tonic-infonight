import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BatterieTelephone } from "./batterie";

function batterieFactice(level: number, charging: boolean, dischargingTime: number) {
  return Object.assign(new EventTarget(), { level, charging, dischargingTime });
}

function afficher(getBattery: unknown, heuresPrevues: number | null = null) {
  vi.stubGlobal("navigator", { getBattery });
  return render(<BatterieTelephone heuresPrevues={heuresPrevues} />);
}

function saisir(libelle: RegExp, valeur: string) {
  fireEvent.change(screen.getByLabelText(libelle), { target: { value: valeur } });
}

describe("bloc batterie du téléphone", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("propose la saisie manuelle sans Battery Status API", () => {
    afficher(undefined);
    expect(screen.getByRole("heading", { name: "Téléphone : batterie" })).toBeInTheDocument();
    expect(screen.getByRole("note")).toHaveTextContent("Mesure automatique indisponible sur ce navigateur");
    expect(screen.getByText(/Indique la charge et la durée/)).toBeInTheDocument();
    saisir(/Charge du téléphone/, "80");
    saisir(/Durée de la sortie/, "2");
    expect(screen.getByRole("status")).toHaveTextContent("Batterie SUFFISANTE");
    expect(screen.getByRole("status")).toHaveTextContent("estimation pour GPS actif");
  });

  it("utilise la durée choisie plus haut et conseille de recharger", () => {
    afficher(undefined, 4);
    expect(screen.getByText("Durée de sortie prévue : 4 h.")).toBeInTheDocument();
    expect(screen.queryByLabelText(/Durée de la sortie/)).toBeNull();
    saisir(/Charge du téléphone/, "30");
    expect(screen.getByRole("status")).toHaveTextContent("Batterie INSUFFISANTE");
    expect(screen.getByRole("status")).toHaveTextContent("Recharger avant de partir");
  });

  it("lit la batterie du téléphone, suit ses changements et se désabonne", async () => {
    const batterie = batterieFactice(0.5, false, 3 * 3600);
    const retrait = vi.spyOn(batterie, "removeEventListener");
    const { unmount } = afficher(() => Promise.resolve(batterie), 2.5);
    expect(await screen.findByText("50 %")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Batterie JUSTE");
    expect(screen.getByRole("status")).toHaveTextContent("d'après le téléphone");
    expect(screen.queryByRole("note")).toBeNull();

    act(() => {
      Object.assign(batterie, { level: 0.9, charging: true });
      batterie.dispatchEvent(new Event("chargingchange"));
    });
    expect(screen.getByText("90 %")).toBeInTheDocument();
    expect(screen.getByText(/en charge/)).toBeInTheDocument();

    unmount();
    expect(retrait).toHaveBeenCalledTimes(3);
  });

  it("n'ajoute aucun écouteur si le bloc est démonté avant la réponse du téléphone", async () => {
    const batterie = batterieFactice(0.5, false, Infinity);
    const ajout = vi.spyOn(batterie, "addEventListener");
    const retrait = vi.spyOn(batterie, "removeEventListener");
    let repondre: (b: typeof batterie) => void = () => {};
    const { unmount } = afficher(() => new Promise((resolve) => (repondre = resolve)));
    unmount();
    await act(async () => repondre(batterie));
    expect(ajout).not.toHaveBeenCalled();
    expect(retrait).not.toHaveBeenCalled();
  });

  it("attend la mesure du téléphone sans rien inventer", () => {
    afficher(() => new Promise(() => {}));
    expect(screen.getByText("Lecture de la batterie du téléphone…")).toBeInTheDocument();
  });

  it("repasse en saisie si le navigateur refuse la mesure", async () => {
    afficher(() => Promise.reject(new Error("refus")));
    expect(await screen.findByRole("note")).toHaveTextContent("indisponible");
  });
});
