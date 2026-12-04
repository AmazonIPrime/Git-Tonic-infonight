import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { formaterHorodatage } from "@/lib/domain/qg";
import type { EvenementEntrant } from "@/lib/domain/qg-contrat";
import { magasinCapteurs, type Capteurs } from "./capteurs";
import { magasinEchec, magasinFile, viderFile } from "./file-envoi";
import { ReglagesTelephone } from "./reglages";
import { CLE_SURVEILLANCE, CLE_TELEASSISTANCE, inscrireDeblocageSon, magasinPause } from "./reglages-memorises";

let reseau = true;
const ordre: string[] = [];
const requestPermission = vi.fn(() => {
  ordre.push("mouvement");
  return Promise.resolve("granted");
});
const debloquer = vi.fn(() => {
  ordre.push("son");
  return Promise.resolve("pret" as const);
});
const getCurrentPosition = vi.fn(() => ordre.push("gps"));

const interrupteur = (nom: RegExp) => screen.getByRole("switch", { name: nom });
const evenements = () => magasinFile.lire().flatMap((e) => (e.route === "evenement" ? [e.donnee] : [])) as EvenementEntrant[];
const ligne = (libelle: string) => screen.getByText(libelle).closest("div") as HTMLElement;

async function cliquer(element: HTMLElement) {
  await act(async () => fireEvent.click(element));
}

function capteurs(partiel: Partial<Capteurs>) {
  act(() => magasinCapteurs.ecrire({ ...magasinCapteurs.initial, ...partiel }));
}

describe("page « Ce téléphone »", () => {
  beforeEach(() => {
    reseau = true;
    ordre.length = 0;
    vi.stubGlobal("DeviceMotionEvent", { requestPermission });
    vi.stubGlobal("navigator", { vibrate: vi.fn(), geolocation: { getCurrentPosition } });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: RequestInit) => {
        if (!reseau) throw new TypeError("hors ligne");
        const { evenements: liste } = JSON.parse(String(init.body)) as { evenements: { id: string }[] };
        return { ok: true, status: 200, json: async () => ({ acceptes: liste.map((e) => e.id), refuses: [] }) };
      }),
    );
    inscrireDeblocageSon(debloquer);
  });
  afterEach(async () => {
    reseau = true;
    await viderFile();
    inscrireDeblocageSon(null);
    localStorage.clear();
    magasinEchec.ecrire(false);
    magasinCapteurs.ecrire(magasinCapteurs.initial);
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("met « Je vais bien » et le SOS avant l'activation, pour qu'ils se voient sans défiler", () => {
    render(<ReglagesTelephone />);
    const jeVaisBien = screen.getByRole("button", { name: "Je vais bien" });
    const sos = screen.getByRole("button", { name: /^SOS/ });
    const activation = interrupteur(/Télé-assistance active/);
    expect(jeVaisBien.compareDocumentPosition(sos) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(sos.compareDocumentPosition(activation) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("active tout d'un seul geste : capteur de mouvement iOS d'abord, puis son et GPS", async () => {
    render(<ReglagesTelephone />);
    expect(interrupteur(/Télé-assistance active/)).toHaveAttribute("aria-checked", "false");
    await cliquer(interrupteur(/Télé-assistance active/));
    expect(ordre).toEqual(["mouvement", "son", "gps"]);
    expect(localStorage.getItem(CLE_TELEASSISTANCE)).toBe("oui");
    expect(localStorage.getItem(CLE_SURVEILLANCE)).toBe("oui");
    expect(interrupteur(/Télé-assistance active/)).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("status", { name: "État de la télé-assistance" })).toHaveTextContent("Télé-assistance active : le QG reçoit tes nouvelles.");
  });

  it("dit ce qui manque après l'activation : mouvement refusé, pas de son", async () => {
    requestPermission.mockResolvedValueOnce("denied");
    inscrireDeblocageSon(null);
    render(<ReglagesTelephone />);
    await cliquer(interrupteur(/Télé-assistance active/));
    const statut = screen.getByRole("status", { name: "État de la télé-assistance" });
    expect(statut).toHaveTextContent("Capteur de mouvement refusé");
    expect(statut).toHaveTextContent("Pas de son sur ce navigateur");
  });

  it("coupe la relance seule, puis toute la télé-assistance", async () => {
    localStorage.setItem(CLE_TELEASSISTANCE, "oui");
    localStorage.setItem(CLE_SURVEILLANCE, "oui");
    render(<ReglagesTelephone />);
    await cliquer(interrupteur(/^Relance « Tout va bien \? »$/));
    expect(localStorage.getItem(CLE_SURVEILLANCE)).toBeNull();
    expect(interrupteur(/^Relance/)).toHaveAccessibleDescription(/Après 20 min sans mouvement ni toucher/);
    expect(interrupteur(/Télé-assistance active/)).toHaveAttribute("aria-checked", "true");
    await cliquer(interrupteur(/Télé-assistance active/));
    expect(localStorage.getItem(CLE_TELEASSISTANCE)).toBeNull();
    expect(screen.queryByRole("switch", { name: /Relance/ })).toBeNull();
    expect(screen.getByRole("status", { name: "État de la télé-assistance" })).toHaveTextContent("Télé-assistance arrêtée");
  });

  it("« Je vais bien » part en check-in avec la position, et dit s'il attend le réseau", async () => {
    capteurs({ position: { lat: 1, lon: 2, precisionM: 3, mesureeLe: "2026-12-04T03:00:00.000Z" } });
    reseau = false;
    render(<ReglagesTelephone />);
    await cliquer(screen.getByRole("button", { name: "Je vais bien" }));
    expect(evenements()).toMatchObject([{ type: "checkin", position: { lat: 1, lon: 2 } }]);
    expect(screen.getByText("Pas de réseau : ton « Je vais bien » partira dès son retour.")).toBeInTheDocument();
    reseau = true;
    await cliquer(within(ligne("Envois au QG")).getByRole("button", { name: "Envoyer maintenant" }));
    expect(screen.getByText(/^Reçu par le QG \(envoyé à/)).toBeInTheDocument();
  });

  it("met en pause « Je suis au camp » pour la durée choisie, puis reprend", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-04T03:00:00Z"));
    reseau = false;
    render(<ReglagesTelephone />);
    fireEvent.change(screen.getByLabelText("Durée de la pause"), { target: { value: "2" } });
    await cliquer(screen.getByRole("button", { name: "Je suis au camp" }));
    expect(evenements()).toMatchObject([{ type: "pause", jusqua: "2026-12-04T05:00:00.000Z" }]);
    expect(magasinPause.lire()).toMatchObject({ jusqua: "2026-12-04T05:00:00.000Z" });
    expect(screen.getByText(formaterHorodatage("2026-12-04T05:00:00.000Z", { jour: false }))).toBeInTheDocument();
    await cliquer(screen.getByRole("button", { name: "Reprendre maintenant" }));
    expect(evenements().map((e) => e.type)).toEqual(["pause", "reprise"]);
    expect(magasinPause.lire()).toBeNull();
    vi.useRealTimers();
  });

  it("montre l'état réel des capteurs, « indisponible » quand ils manquent", async () => {
    render(<ReglagesTelephone />);
    expect(ligne("Position GPS")).toHaveTextContent("Pas encore relevé");
    expect(ligne("Batterie")).toHaveTextContent("Pas encore lue");
    capteurs({
      gps: "actif",
      position: { lat: 1, lon: 2, precisionM: 7, mesureeLe: "2026-12-04T03:00:00.000Z" },
      mouvement: "a_autoriser",
      chute: "indisponible",
      batterie: { niveau: 0.42, enCharge: true },
      ecran: "actif",
    });
    expect(ligne("Position GPS")).toHaveTextContent(`Relevée à ${formaterHorodatage("2026-12-04T03:00:00.000Z", { jour: false })}, ± 7 m`);
    expect(ligne("Batterie")).toHaveTextContent("42 %, en charge");
    expect(ligne("Détection de chute")).toHaveTextContent("Indisponible");
    expect(ligne("Écran")).toHaveTextContent("Gardé allumé");
    await cliquer(screen.getByRole("button", { name: "Autoriser le capteur de mouvement" }));
    expect(requestPermission).toHaveBeenCalledOnce();
    expect(ligne("Mouvement")).toHaveTextContent("Actif");
    capteurs({ gps: "refuse", batterie: "indisponible" });
    expect(ligne("Position GPS")).toHaveTextContent("Accès à la position refusé");
    expect(ligne("Batterie")).toHaveTextContent("Indisponible sur ce navigateur");
    capteurs({ gps: "actif", position: { lat: 1, lon: 2, precisionM: null, mesureeLe: "2026-12-04T03:00:00.000Z" }, batterie: { niveau: 0.5, enCharge: false } });
    expect(ligne("Position GPS")).not.toHaveTextContent("±");
    expect(ligne("Batterie")).toHaveTextContent(/^Batterie50 %$/);
  });

  it("dit les envois en attente et le dernier envoi réussi", async () => {
    reseau = false;
    render(<ReglagesTelephone />);
    expect(ligne("Envois au QG")).toHaveTextContent("Tout est transmis");
    await cliquer(screen.getByRole("button", { name: "Je vais bien" }));
    expect(ligne("Envois au QG")).toHaveTextContent("1 en attente (pas de réseau)");
    reseau = true;
    await act(async () => viderFile());
    expect(ligne("Envois au QG")).toHaveTextContent(/Tout est transmis \(dernier envoi à \d\d:\d\d\)/);
  });
});
