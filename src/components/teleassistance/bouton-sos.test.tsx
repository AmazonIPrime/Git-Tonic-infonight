import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { EvenementEntrant } from "@/lib/domain/qg-contrat";
import { DUREE_APPUI_SOS_MS } from "@/lib/domain/qg-telephone";
import { BoutonSos, VIBRATION_DEBUT_SOS, VIBRATION_SOS } from "./bouton-sos";
import { magasinCapteurs } from "./capteurs";
import { ajouterContactUrgence } from "./contacts-urgence";
import { GARDE_CLIC_MS } from "./fenetre-urgence";
import { magasinEchec, magasinFile, viderFile } from "./file-envoi";

const vibrate = vi.fn();
const getCurrentPosition = vi.fn();
let reseau = false;

const bouton = () => screen.getByRole("button", { name: /SOS|Maintiens/ });
const confirmation = () => screen.queryByRole("alertdialog");
const evenements = () => magasinFile.lire().flatMap((e) => (e.route === "evenement" ? [e.donnee] : [])) as EvenementEntrant[];
const routes = () => magasinFile.lire().map((e) => e.route);

async function patienter(ms: number) {
  await act(async () => vi.advanceTimersByTime(ms));
}

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
});

describe("bouton SOS à appui long", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-04T03:00:00Z"));
    reseau = false;
    vi.stubGlobal("navigator", { vibrate, geolocation: { getCurrentPosition } });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: RequestInit) => {
        if (!reseau) throw new TypeError("hors ligne");
        const corps = JSON.parse(String(init.body)) as { evenements?: { id: string }[]; battements?: { id: string }[] };
        const ids = [...(corps.evenements ?? []), ...(corps.battements ?? [])].map((e) => e.id);
        return { ok: true, status: 200, json: async () => ({ acceptes: ids, refuses: [] }) };
      }),
    );
    magasinCapteurs.ecrire({
      ...magasinCapteurs.initial,
      position: { lat: -22.5, lon: 17.1, precisionM: 9, mesureeLe: "2026-12-04T02:59:00.000Z" },
    });
  });
  afterEach(async () => {
    reseau = true;
    await viderFile();
    localStorage.clear();
    magasinEchec.ecrire(false);
    magasinCapteurs.ecrire(magasinCapteurs.initial);
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("relâché avant 2 s, ne déclenche rien", async () => {
    render(<BoutonSos />);
    await act(async () => fireEvent.pointerDown(bouton(), { pointerId: 1 }));
    expect(vibrate).toHaveBeenCalledWith(VIBRATION_DEBUT_SOS);
    expect(bouton()).toHaveTextContent("Maintiens…");
    await patienter(DUREE_APPUI_SOS_MS - 100);
    await act(async () => fireEvent.pointerUp(bouton(), { pointerId: 1 }));
    await patienter(DUREE_APPUI_SOS_MS);
    expect(evenements()).toEqual([]);
    expect(confirmation()).toBeNull();
    expect(vibrate).toHaveBeenLastCalledWith(0);
    expect(bouton()).toHaveTextContent("SOS");
  });

  it("maintenu 2 s, envoie le SOS avec la position et confirme, même hors réseau", async () => {
    ajouterContactUrgence("Sarah", "+267 12 345 678");
    render(<BoutonSos />);
    await act(async () => fireEvent.pointerDown(bouton(), { pointerId: 1 }));
    await patienter(DUREE_APPUI_SOS_MS);
    expect(vibrate).toHaveBeenLastCalledWith(VIBRATION_SOS);
    expect(evenements()).toMatchObject([{ type: "sos", date: "2026-12-04T03:00:02.000Z", position: { lat: -22.5, lon: 17.1 } }]);
    expect(confirmation()).toHaveAccessibleName("SOS en attente de réseau");
    expect(confirmation()).toHaveAccessibleDescription(/Pas de réseau : 1 envoi en file/);
    const sms = screen.getByRole("link", { name: "SMS à Sarah" }).getAttribute("href") ?? "";
    expect(sms).toContain(encodeURIComponent("SOS : j'ai besoin d'aide"));
    expect(sms).toContain(encodeURIComponent("Ma position : -22.5000, 17.1000."));
    reseau = true;
    await act(async () => viderFile());
    expect(confirmation()).toHaveAccessibleName("SOS envoyé au QG");
    await patienter(GARDE_CLIC_MS);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Fermer (le SOS reste actif)" })));
    expect(confirmation()).toBeNull();
  });

  it("se déclenche aussi au clavier, Espace ou Entrée gardée enfoncée, sans répétition", async () => {
    render(<BoutonSos />);
    await act(async () => fireEvent.keyDown(bouton(), { key: "Enter" }));
    await act(async () => fireEvent.keyDown(bouton(), { key: "Enter", repeat: true }));
    await act(async () => fireEvent.keyDown(bouton(), { key: "a" }));
    await patienter(DUREE_APPUI_SOS_MS / 2);
    await act(async () => fireEvent.keyUp(bouton(), { key: " " }));
    await patienter(DUREE_APPUI_SOS_MS);
    expect(evenements()).toEqual([]);
    await act(async () => fireEvent.keyDown(bouton(), { key: " " }));
    await act(async () => fireEvent.keyUp(bouton(), { key: "Shift" }));
    await patienter(DUREE_APPUI_SOS_MS);
    expect(evenements().map((e) => e.type)).toEqual(["sos"]);
  });

  it("le doigt qui se lève après l'appui ne touche pas l'écran de confirmation, ni au-dessus d'un lien SMS", async () => {
    ajouterContactUrgence("Sarah", "+267 12 345 678");
    render(<BoutonSos />);
    const sos = bouton();
    await act(async () => fireEvent.pointerDown(sos, { pointerId: 1 }));
    await patienter(DUREE_APPUI_SOS_MS + 1500);
    // Le doigt se lève alors que le dialogue est ouvert : le clic tombe sur « Fermer » ou sur le lien SMS.
    await act(async () => fireEvent.pointerUp(sos, { pointerId: 1 }));
    const fermer = screen.getByRole("button", { name: "Fermer (le SOS reste actif)" });
    const clic = new MouseEvent("click", { bubbles: true, cancelable: true });
    const lien = screen.getByRole("link", { name: "SMS à Sarah" });
    await act(async () => {
      lien.dispatchEvent(clic);
    });
    expect(clic.defaultPrevented).toBe(true);
    await act(async () => fireEvent.click(fermer));
    expect(confirmation()).not.toBeNull();
    await patienter(GARDE_CLIC_MS);
    await act(async () => fireEvent.click(fermer));
    expect(confirmation()).toBeNull();
  });

  it("une touche Espace ou Entrée gardée enfoncée jusqu'au dialogue ne le ferme pas non plus", async () => {
    render(<BoutonSos />);
    await act(async () => fireEvent.keyDown(bouton(), { key: "Enter" }));
    await patienter(DUREE_APPUI_SOS_MS);
    const fermer = screen.getByRole("button", { name: "Fermer (le SOS reste actif)" });
    await act(async () => fireEvent.keyDown(fermer, { key: "Enter", repeat: true }));
    await act(async () => fireEvent.click(fermer));
    expect(confirmation()).not.toBeNull();
    await act(async () => fireEvent.keyUp(fermer, { key: " " }));
    await act(async () => fireEvent.click(fermer));
    expect(confirmation()).not.toBeNull();
    await patienter(GARDE_CLIC_MS);
    await act(async () => fireEvent.keyDown(fermer, { key: "Enter" }));
    await act(async () => fireEvent.keyDown(fermer, { key: "Enter" }));
    await act(async () => fireEvent.keyUp(fermer, { key: "Enter" }));
    await act(async () => fireEvent.click(fermer));
    expect(confirmation()).toBeNull();
  });

  it("annule une fausse alerte en visant ce SOS", async () => {
    render(<BoutonSos />);
    await act(async () => fireEvent.pointerDown(bouton(), { pointerId: 1 }));
    await patienter(DUREE_APPUI_SOS_MS);
    await patienter(GARDE_CLIC_MS);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Annuler le SOS (fausse alerte)" })));
    const [sos, annulation] = evenements();
    expect(annulation).toMatchObject({ type: "sos_annule", cible: sos.id });
    expect(confirmation()).toBeNull();
  });

  it("sans position fraîche, le SOS part tout de suite et une position fraîche suit dans un battement", async () => {
    magasinCapteurs.ecrire(magasinCapteurs.initial);
    getCurrentPosition.mockImplementation((ok: PositionCallback) =>
      ok({ coords: { latitude: 3, longitude: 4, accuracy: 5 }, timestamp: Date.now() } as unknown as GeolocationPosition),
    );
    render(<BoutonSos />);
    await act(async () => fireEvent.pointerDown(bouton(), { pointerId: 1 }));
    await patienter(DUREE_APPUI_SOS_MS);
    expect(evenements()[0]).toMatchObject({ type: "sos", position: null });
    expect(routes()).toEqual(["evenement", "battement"]);
    expect(magasinFile.lire()[1].donnee).toMatchObject({ raison: "position", position: { lat: 3, lon: 4 } });
    expect(confirmation()).toHaveAccessibleDescription(/Pas de réseau/);
  });

  it("annule l'appui si le doigt glisse hors du bouton, et bloque le menu contextuel", async () => {
    render(<BoutonSos />);
    await act(async () => fireEvent.pointerDown(bouton(), { pointerId: 1 }));
    await act(async () => fireEvent.pointerLeave(bouton(), { pointerId: 1 }));
    await patienter(DUREE_APPUI_SOS_MS);
    expect(evenements()).toEqual([]);
    expect(fireEvent.contextMenu(bouton())).toBe(false);
  });
});
