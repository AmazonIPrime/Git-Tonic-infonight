import { act, fireEvent, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { DELAI_REPONSE_MIN, MOTIF_VIBRATION_ALERTE, RAPPEL_RELANCE_MS, RELANCE_INACTIVITE_MIN, formaterHorodatage } from "@/lib/domain/qg";
import type { ContactUrgence } from "./contacts-urgence";
import { GARDE_CLIC_MS } from "./fenetre-urgence";
import { bipSiPret } from "@/app/qg/audio";
import { magasinCapteurs } from "./capteurs";
import { magasinEchec, magasinFile, viderFile } from "./file-envoi";
import { FenetreRelance, useRelance } from "./relance";
import { magasinPause } from "./reglages-memorises";

vi.mock("@/app/qg/audio", async (original) => ({ ...(await original<typeof import("@/app/qg/audio")>()), bipSiPret: vi.fn() }));

const MINUTE = 60_000;
const SARAH: ContactUrgence = { nom: "Sarah", telephone: "+267 12 345 678" };
const ici = (hhmm: string) => formaterHorodatage(`2026-12-03T${hhmm}:00.000Z`, { jour: false });
const avant = (hhmm: string) => `Sans réponse avant ${ici(hhmm)}, le QG sera alerté.`;
const vibrate = vi.fn();
let visibilite: DocumentVisibilityState = "visible";
let reseau = true;

function Banc({ active = true, contacts = [] }: Readonly<{ active?: boolean; contacts?: ContactUrgence[] }>) {
  const contexte = useRef<AudioContext | null>(null);
  const { relance, repondre, demanderAide } = useRelance(active, contexte);
  return relance ? <FenetreRelance relance={relance} repondre={repondre} demanderAide={demanderAide} contacts={contacts} /> : null;
}

async function patienter(ms: number) {
  await act(async () => vi.advanceTimersByTime(ms));
}

const relance = () => screen.queryByRole("alertdialog", { name: "Tout va bien ?" });
const types = () => magasinFile.lire().map((e) => (e.route === "evenement" ? e.donnee.type : "battement"));

async function changerVisibilite(etat: DocumentVisibilityState) {
  visibilite = etat;
  await act(async () => document.dispatchEvent(new Event("visibilitychange")));
}

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
});

describe("relance « Tout va bien ? » du téléphone", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-03T22:00:00Z"));
    visibilite = "visible";
    reseau = false;
    vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visibilite);
    vi.stubGlobal("navigator", { vibrate });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: RequestInit) => {
        if (!reseau) throw new TypeError("hors ligne");
        const { evenements } = JSON.parse(String(init.body)) as { evenements: { id: string }[] };
        return { ok: true, status: 200, json: async () => ({ acceptes: evenements.map((e) => e.id), refuses: [] }) };
      }),
    );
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
    vi.restoreAllMocks();
  });

  it("demande « Tout va bien ? » après l'inactivité, vibre et bipe toutes les 10 s", async () => {
    render(<Banc />);
    await patienter(RELANCE_INACTIVITE_MIN * MINUTE - RAPPEL_RELANCE_MS);
    expect(relance()).toBeNull();
    await patienter(RAPPEL_RELANCE_MS);
    expect(relance()).toHaveAccessibleDescription(`Aucun mouvement ni toucher depuis ${ici("22:00")}. ${avant("22:25")}`);
    expect(relance()).toHaveAttribute("open");
    expect(vibrate).toHaveBeenCalledExactlyOnceWith(MOTIF_VIBRATION_ALERTE);
    expect(bipSiPret).toHaveBeenCalledOnce();
    await patienter(RAPPEL_RELANCE_MS * 2);
    expect(vibrate).toHaveBeenCalledTimes(3);
  });

  it("repart de zéro à chaque toucher ou mouvement net, puis ne cède qu'au bouton", async () => {
    render(<Banc />);
    await patienter((RELANCE_INACTIVITE_MIN - 1) * MINUTE);
    await act(async () => fireEvent.pointerDown(document.body));
    await patienter((RELANCE_INACTIVITE_MIN - 1) * MINUTE);
    await act(async () => fireEvent.keyDown(document.body, { key: "a" }));
    await patienter((RELANCE_INACTIVITE_MIN - 1) * MINUTE);
    const bouger = (x: number) =>
      act(async () => {
        globalThis.dispatchEvent(Object.assign(new Event("devicemotion"), { acceleration: { x, y: 0, z: 0 } }));
      });
    await bouger(4);
    await patienter((RELANCE_INACTIVITE_MIN - 1) * MINUTE);
    expect(relance()).toBeNull();
    await bouger(0.2);
    vi.setSystemTime(Date.now() + 2 * MINUTE);
    await bouger(4);
    expect(relance()).not.toBeNull();
    await act(async () => fireEvent.pointerDown(document.body));
    await patienter(MINUTE);
    expect(relance()).not.toBeNull();
  });

  it("répond par un check-in mis en file et arrête la relance", async () => {
    render(<Banc />);
    await patienter(RELANCE_INACTIVITE_MIN * MINUTE);
    await patienter(GARDE_CLIC_MS);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Oui, je vais bien" })));
    expect(relance()).toBeNull();
    expect(vibrate).toHaveBeenLastCalledWith(0);
    expect(types()).toEqual(["checkin"]);
    await patienter(RELANCE_INACTIVITE_MIN * MINUTE - RAPPEL_RELANCE_MS);
    expect(relance()).toBeNull();
  });

  it("« J'ai besoin d'aide » envoie le SOS tout de suite, garde l'écran ouvert, et « Oui, je vais bien » l'annule", async () => {
    magasinCapteurs.ecrire({ ...magasinCapteurs.initial, position: { lat: -22.5, lon: 17.1, precisionM: 8, mesureeLe: "2026-12-03T22:00:00.000Z" } });
    render(<Banc />);
    await patienter(RELANCE_INACTIVITE_MIN * MINUTE);
    await patienter(GARDE_CLIC_MS);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "J'ai besoin d'aide" })));
    expect(types()).toEqual(["sos"]);
    expect(magasinFile.lire()[0].donnee).toMatchObject({ position: { lat: -22.5, lon: 17.1 } });
    expect(relance()).toHaveAccessibleDescription(/demande d'aide est envoyée au QG/);
    expect(screen.queryByRole("button", { name: "J'ai besoin d'aide" })).toBeNull();
    // La relance qui continue de tourner ne perd pas la demande d'aide.
    await patienter((DELAI_REPONSE_MIN + 1) * MINUTE);
    expect(relance()).toHaveAccessibleDescription(/demande d'aide est envoyée au QG/);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Oui, je vais bien" })));
    expect(types().filter((t) => t === "sos_annule")).toHaveLength(1);
    expect(types().at(-1)).toBe("checkin");
    expect(relance()).toBeNull();
  });

  it("prévient le QG par la file sans réponse, une seule fois, et dit si le réseau manque", async () => {
    render(<Banc />);
    await patienter((RELANCE_INACTIVITE_MIN + DELAI_REPONSE_MIN) * MINUTE);
    expect(types()).toEqual(["relance_sans_reponse"]);
    expect(relance()).toHaveAccessibleDescription(/QG pas encore prévenu \(pas de réseau\)/);
    await patienter(MINUTE);
    expect(types()).toEqual(["relance_sans_reponse"]);
    reseau = true;
    await act(async () => viderFile());
    expect(relance()).toHaveAccessibleDescription(/Pas de réponse : le QG est alerté/);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Oui, je vais bien" })));
    await act(async () => viderFile());
    await patienter((RELANCE_INACTIVITE_MIN + DELAI_REPONSE_MIN) * MINUTE);
    const envoyees = vi
      .mocked(fetch)
      .mock.calls.flatMap(([, init]) => (JSON.parse(String(init?.body)) as { evenements: { id: string; type: string }[] }).evenements)
      .filter((e) => e.type === "relance_sans_reponse");
    expect(new Set(envoyees.map((e) => e.id)).size).toBe(2);
  });

  it("dit l'envoi en cours tant que le serveur n'a pas répondu", async () => {
    reseau = true;
    let liberer: () => void = () => undefined;
    vi.mocked(fetch).mockImplementationOnce(() => new Promise((_, ko) => (liberer = () => ko(new TypeError("coupé")))));
    render(<Banc />);
    await patienter((RELANCE_INACTIVITE_MIN + DELAI_REPONSE_MIN) * MINUTE);
    expect(relance()).toHaveAccessibleDescription(/alerte en cours d'envoi au QG/);
    await act(async () => liberer());
  });

  it("au déverrouillage après plus de 25 min, relance le délai au lieu d'alerter le QG", async () => {
    render(<Banc />);
    visibilite = "hidden";
    vi.setSystemTime(Date.now() + (RELANCE_INACTIVITE_MIN + DELAI_REPONSE_MIN + 5) * MINUTE);
    await changerVisibilite("visible");
    expect(relance()).toHaveAccessibleDescription(new RegExp(avant("22:35")));
    expect(types()).toEqual([]);
  });

  it("ne prévient jamais le QG page cachée", async () => {
    render(<Banc />);
    await changerVisibilite("hidden");
    await patienter(3 * 60 * MINUTE);
    expect(types()).toEqual([]);
    expect(relance()).toHaveAccessibleDescription(/Réponds dès que tu vois ce message\./);
  });

  it("se tait pendant une pause « Je suis au camp », et reprend après", async () => {
    magasinPause.ecrire({ id: "pause-0001", depuis: "2026-12-03T22:00:00.000Z", jusqua: "2026-12-03T23:00:00.000Z" });
    render(<Banc />);
    await patienter(60 * MINUTE);
    expect(relance()).toBeNull();
    await patienter(RELANCE_INACTIVITE_MIN * MINUTE);
    expect(relance()).not.toBeNull();
  });

  it("n'existe pas quand elle est coupée", async () => {
    render(<Banc active={false} />);
    await patienter(2 * 60 * MINUTE);
    expect(relance()).toBeNull();
  });

  it("propose un SMS tout prêt, avec la dernière position connue", async () => {
    magasinCapteurs.ecrire({ ...magasinCapteurs.initial, position: { lat: -22.56789, lon: 17.1234, precisionM: 8, mesureeLe: "2026-12-03T22:00:00.000Z" } });
    render(<Banc contacts={[SARAH]} />);
    await patienter(RELANCE_INACTIVITE_MIN * MINUTE);
    const lien = screen.getByRole("link", { name: "SMS à Sarah" });
    expect(lien.getAttribute("href")).toContain("sms:+26712345678?body=");
    expect(lien.getAttribute("href")).toContain(encodeURIComponent("Ma position : -22.5679, 17.1234."));
  });
});
