import { act, fireEvent, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GRAVITE, MOTIF_VIBRATION_ALERTE } from "@/lib/domain/qg";
import { DELAI_CONFIRMATION_CHUTE_S } from "@/lib/domain/qg-chute";
import type { EvenementEntrant } from "@/lib/domain/qg-contrat";
import { bipSiPret } from "@/app/qg/audio";
import { magasinCapteurs } from "./capteurs";
import { FenetreChute, secondesRestantes, useChute } from "./chute";
import type { ContactUrgence } from "./contacts-urgence";
import { GARDE_CLIC_MS } from "./fenetre-urgence";
import { magasinEchec, magasinFile, viderFile } from "./file-envoi";

vi.mock("@/app/qg/audio", async (original) => ({ ...(await original<typeof import("@/app/qg/audio")>()), bipSiPret: vi.fn() }));

const SARAH: ContactUrgence = { nom: "Sarah", telephone: "+267 12 345 678" };
const vibrate = vi.fn();
const getCurrentPosition = vi.fn();

function Banc({ active = true }: Readonly<{ active?: boolean }>) {
  const contexte = useRef<AudioContext | null>(null);
  const { chute, maintenant, repondre, demanderAide } = useChute(active, contexte);
  return chute ? <FenetreChute chute={chute} maintenantMs={maintenant} repondre={repondre} demanderAide={demanderAide} contacts={[SARAH]} /> : null;
}

/** Relevés réels simulés à 50 Hz : `g` en multiples de la gravité, pendant `dureeMs`. */
async function releves(g: number, dureeMs: number, avecGravite = true) {
  await act(async () => {
    for (let t = 0; t < dureeMs; t += 20) {
      vi.advanceTimersByTime(20);
      const accelerationIncludingGravity = avecGravite ? { x: 0, y: 0, z: g * GRAVITE } : null;
      globalThis.dispatchEvent(Object.assign(new Event("devicemotion"), { accelerationIncludingGravity, acceleration: null }));
    }
  });
}

async function tomber() {
  await releves(1, 500);
  await releves(0.2, 300);
  await releves(3.4, 40);
  await releves(1, 2400);
}

async function patienter(ms: number) {
  await act(async () => vi.advanceTimersByTime(ms));
}

const fenetre = () => screen.queryByRole("alertdialog", { name: "Tu es tombé ?" });
const evenements = () => magasinFile.lire().flatMap((e) => (e.route === "evenement" ? [e.donnee] : [])) as EvenementEntrant[];

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
});

describe("détection de chute sur le téléphone", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-04T03:00:00Z"));
    vi.stubGlobal("navigator", { vibrate, geolocation: { getCurrentPosition } });
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new TypeError("hors ligne"))));
    magasinCapteurs.ecrire({
      ...magasinCapteurs.initial,
      position: { lat: -22.5, lon: 17.1, precisionM: 9, mesureeLe: "2026-12-04T02:59:30.000Z" },
    });
  });
  afterEach(async () => {
    await viderFile();
    localStorage.clear();
    magasinEchec.ecrire(false);
    magasinCapteurs.ecrire(magasinCapteurs.initial);
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("ouvre « Tu es tombé ? » après une vraie chute, alerte, et compte 30 s", async () => {
    render(<Banc />);
    await tomber();
    expect(fenetre()).toHaveAttribute("open");
    expect(magasinCapteurs.lire().chute).toBe("actif");
    expect(vibrate).toHaveBeenCalledWith(MOTIF_VIBRATION_ALERTE);
    expect(bipSiPret).toHaveBeenCalled();
    expect(screen.getByRole("timer")).toHaveTextContent(String(DELAI_CONFIRMATION_CHUTE_S));
    expect(screen.getByText(/Sans réponse dans 30 secondes/)).toBeInTheDocument();
    await patienter(21_000);
    expect(screen.getByRole("timer")).toHaveTextContent("9");
    expect(screen.getByText("Plus que 10 secondes avant l'alerte au QG.")).toBeInTheDocument();
    expect(evenements()).toEqual([]);
  });

  it("« Je vais bien » dans les 30 s annule la chute et vaut check-in, sans rien dire au QG d'une chute", async () => {
    render(<Banc />);
    await tomber();
    await patienter(GARDE_CLIC_MS);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Je vais bien" })));
    expect(fenetre()).toBeNull();
    expect(vibrate).toHaveBeenLastCalledWith(0);
    expect(evenements().map((e) => e.type)).toEqual(["chute_annulee", "checkin"]);
    await patienter(60_000);
    expect(evenements().some((e) => e.type === "chute")).toBe(false);
  });

  it("sans réponse, envoie la chute au QG, datée du choc et avec la position, puis propose les SMS", async () => {
    render(<Banc />);
    await tomber();
    await patienter(DELAI_CONFIRMATION_CHUTE_S * 1000);
    const [chute] = evenements();
    expect(chute).toMatchObject({ type: "chute", date: "2026-12-04T03:00:00.820Z", position: { lat: -22.5, lon: 17.1 } });
    expect(screen.getByText(/le QG est alerté/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "SMS à Sarah" }).getAttribute("href")).toContain(encodeURIComponent("Ma position : -22.5000, 17.1000."));
    await patienter(10_000);
    expect(evenements()).toHaveLength(1);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Je vais bien" })));
    expect(evenements().map((e) => e.type)).toEqual(["chute", "checkin"]);
  });

  it("« J'ai besoin d'aide » envoie le SOS tout de suite avec la position, sans attendre 30 s ni envoyer la chute à part", async () => {
    render(<Banc />);
    await tomber();
    expect(screen.getByRole("link", { name: "SMS à Sarah" })).toBeInTheDocument();
    await patienter(GARDE_CLIC_MS);
    const aide = screen.getByRole("button", { name: "J'ai besoin d'aide" });
    await act(async () => fireEvent.click(aide));
    expect(evenements()).toMatchObject([{ type: "sos", position: { lat: -22.5, lon: 17.1 } }]);
    expect(screen.queryByRole("button", { name: "J'ai besoin d'aide" })).toBeNull();
    expect(fenetre()).toHaveAccessibleDescription(/demande d'aide est envoyée au QG/);
    await patienter(DELAI_CONFIRMATION_CHUTE_S * 1000 + 5000);
    expect(evenements().map((e) => e.type)).toEqual(["sos"]);
    // « Je vais bien » après une demande d'aide annule ce SOS, puis vaut check-in.
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Je vais bien" })));
    const [sos, annulation, checkin] = evenements();
    expect(annulation).toMatchObject({ type: "sos_annule", cible: sos.id });
    expect(checkin.type).toBe("checkin");
    expect(fenetre()).toBeNull();
  });

  it("joint une position fraîche si la dernière est trop vieille", async () => {
    magasinCapteurs.ecrire({ ...magasinCapteurs.initial, position: { lat: 1, lon: 2, precisionM: null, mesureeLe: "2026-12-04T01:00:00.000Z" } });
    getCurrentPosition.mockImplementation((ok: PositionCallback) =>
      ok({ coords: { latitude: 3, longitude: 4, accuracy: 5 }, timestamp: Date.now() } as unknown as GeolocationPosition),
    );
    render(<Banc />);
    await tomber();
    await patienter(DELAI_CONFIRMATION_CHUTE_S * 1000);
    expect(evenements()[0].position).toMatchObject({ lat: 3, lon: 4 });
  });

  it("ne voit rien quand on marche, ni quand la télé-assistance est coupée", async () => {
    const { rerender } = render(<Banc />);
    await releves(1.4, 500);
    await releves(0.6, 500);
    expect(fenetre()).toBeNull();
    rerender(<Banc active={false} />);
    await tomber();
    expect(fenetre()).toBeNull();
  });

  it("dit la détection indisponible sans accélération avec gravité", async () => {
    render(<Banc />);
    await releves(1, 100, false);
    expect(magasinCapteurs.lire().chute).toBe("indisponible");
  });

  it("compte à rebours calculé sur l'horloge, jamais négatif", () => {
    const chute = { detecteeMs: 0, chocMs: 0, position: null, idAlerte: null, idAide: null };
    expect(secondesRestantes(chute, 0)).toBe(30);
    expect(secondesRestantes(chute, 29_001)).toBe(1);
    expect(secondesRestantes(chute, 90_000)).toBe(0);
  });
});
