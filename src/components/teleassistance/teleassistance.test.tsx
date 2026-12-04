import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CADENCE_BATTEMENT } from "@/lib/domain/qg-contrat";
import { DELAI_PREMIERE_MESURE_MS } from "@/lib/domain/qg";
import { magasinCapteurs } from "./capteurs";
import { CLE_CONTACTS } from "./contacts-urgence";
import { magasinEchec, magasinFile, viderFile } from "./file-envoi";
import { pastilleVisible } from "./pastille";
import { CLE_PAUSE, CLE_SURVEILLANCE, CLE_TELEASSISTANCE, debloquerSonGlobal } from "./reglages-memorises";
import { Teleassistance } from "./teleassistance";

const etat = vi.hoisted(() => ({ chemin: "/cockpit" }));
vi.mock("next/navigation", () => ({ usePathname: () => etat.chemin }));

type Corps = { battements?: { raison: string; position: unknown; batterie: unknown; activite: unknown }[]; contacts?: unknown[] };
let reseau = true;
const appels: { url: string; methode: string; corps: Corps }[] = [];

const COORDS = { latitude: 23.5, longitude: 15.2, accuracy: 10 };
const getCurrentPosition = vi.fn((ok: PositionCallback) => ok({ coords: COORDS, timestamp: Date.now() } as unknown as GeolocationPosition));

const battements = () => appels.filter((a) => a.url === "/api/qg/battement").flatMap((a) => a.corps.battements ?? []);

async function laisserTourner(ms = 0) {
  await act(async () => {
    vi.advanceTimersByTime(ms);
    for (let i = 0; i < 20; i += 1) await Promise.resolve();
  });
}

function activer() {
  localStorage.setItem(CLE_TELEASSISTANCE, "oui");
}

describe("télé-assistance globale du téléphone", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-04T03:00:00Z"));
    reseau = true;
    appels.length = 0;
    etat.chemin = "/cockpit";
    vi.stubGlobal("navigator", {
      vibrate: vi.fn(),
      geolocation: { getCurrentPosition },
      getBattery: () => Promise.resolve({ level: 0.8, charging: false }),
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: RequestInit) => {
        if (!reseau) throw new TypeError("hors ligne");
        const corps = JSON.parse(String(init.body)) as Corps & { evenements?: { id: string }[] };
        appels.push({ url, methode: String(init.method), corps });
        const ids = [...(corps.battements ?? []), ...(corps.evenements ?? [])].map((e) => (e as { id: string }).id);
        return { ok: true, status: 200, json: async () => ({ acceptes: ids, refuses: [] }) };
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
  });

  it("inactive : n'envoie rien et le dit dans la pastille, qui mène aux réglages", async () => {
    render(<Teleassistance />);
    await laisserTourner(CADENCE_BATTEMENT.intervalleMs);
    expect(battements()).toEqual([]);
    const lien = screen.getByRole("link", { name: /Télé-assistance inactive/ });
    expect(lien.getAttribute("href")).toBe("/qg/telephone");
  });

  it("active : envoie un battement réel au démarrage, puis toutes les 3 min", async () => {
    activer();
    localStorage.setItem(CLE_CONTACTS, JSON.stringify([{ nom: "Sarah", telephone: "+267 12 345 678" }]));
    render(<Teleassistance />);
    await laisserTourner();
    expect(battements()).toMatchObject([
      { raison: "demarrage", position: { lat: 23.5, lon: 15.2, precisionM: 10 }, batterie: { niveau: 0.8, enCharge: false }, activite: null },
    ]);
    expect(appels.find((a) => a.url === "/api/qg/contacts")).toMatchObject({ methode: "PUT", corps: { contacts: [{ nom: "Sarah" }] } });
    expect(screen.getByRole("link", { name: /QG informé à l'instant/ })).toBeInTheDocument();
    await laisserTourner(CADENCE_BATTEMENT.intervalleMs - 30_000);
    expect(battements()).toHaveLength(1);
    await laisserTourner(30_000);
    expect(battements().map((b) => b.raison)).toEqual(["demarrage", "periodique"]);
  });

  it("joint le mouvement réel mesuré depuis le dernier battement, et envoie tout de suite à sa reprise", async () => {
    activer();
    render(<Teleassistance />);
    await laisserTourner();
    await act(async () => {
      globalThis.dispatchEvent(Object.assign(new Event("devicemotion"), { acceleration: { x: 3, y: 0, z: 0 } }));
    });
    expect(magasinCapteurs.lire().mouvement).toBe("actif");
    await laisserTourner(30_000);
    expect(battements()[1]).toMatchObject({ raison: "mouvement", activite: { mouvement: true, intensiteMax: 3 } });
  });

  it("hors ligne : garde les battements, le dit, et renvoie tout au retour du réseau", async () => {
    reseau = false;
    activer();
    render(<Teleassistance />);
    await laisserTourner();
    expect(magasinFile.lire()).toHaveLength(1);
    expect(screen.getByRole("link", { name: /Hors ligne, 1 envoi en attente/ })).toBeInTheDocument();
    reseau = true;
    await act(async () => globalThis.dispatchEvent(new Event("online")));
    await laisserTourner();
    expect(battements().map((b) => b.raison)).toEqual(["demarrage", "reprise_reseau"]);
    expect(magasinFile.lire()).toEqual([]);
  });

  it("vide une file laissée par une visite précédente, même télé-assistance coupée", async () => {
    reseau = false;
    activer();
    const { unmount } = render(<Teleassistance />);
    await laisserTourner();
    unmount();
    localStorage.removeItem(CLE_TELEASSISTANCE);
    reseau = true;
    render(<Teleassistance />);
    await laisserTourner();
    expect(battements()).toHaveLength(1);
  });

  it("dit la pause en cours dans la pastille", async () => {
    activer();
    localStorage.setItem(CLE_PAUSE, JSON.stringify({ id: "pause-001", depuis: "2026-12-04T03:00:00.000Z", jusqua: "2026-12-04T09:00:00.000Z" }));
    render(<Teleassistance />);
    await laisserTourner();
    expect(screen.getByRole("link", { name: /Télé-assistance en pause jusqu'à/ })).toBeInTheDocument();
  });

  it("ne s'allume pas sur la seule ancienne surveillance active (cliquée jadis sur l'écran du QG)", async () => {
    localStorage.setItem(CLE_SURVEILLANCE, "oui");
    render(<Teleassistance />);
    await laisserTourner(CADENCE_BATTEMENT.intervalleMs);
    expect(battements()).toEqual([]);
    expect(screen.getByRole("link", { name: /Télé-assistance inactive/ })).toBeInTheDocument();
  });

  it("dit le capteur de mouvement indisponible quand il se tait", async () => {
    activer();
    vi.stubGlobal("DeviceMotionEvent", class {});
    render(<Teleassistance />);
    await laisserTourner(DELAI_PREMIERE_MESURE_MS);
    expect(magasinCapteurs.lire().mouvement).toBe("indisponible");
  });

  it("inscrit le déblocage du son pour la page de réglages, et le retire en partant", async () => {
    const { unmount } = render(<Teleassistance />);
    expect(await debloquerSonGlobal()).toBe("impossible");
    unmount();
    expect(await debloquerSonGlobal()).toBe("impossible");
  });

  it("masque la pastille sur la carte, le QG, la page de réglages et le test de vigilance", () => {
    expect(pastilleVisible("/carte")).toBe(false);
    expect(pastilleVisible("/qg")).toBe(false);
    expect(pastilleVisible("/qg/telephone")).toBe(false);
    expect(pastilleVisible("/qg/vigilance")).toBe(false);
    expect(pastilleVisible("/sante")).toBe(true);
    etat.chemin = "/carte";
    render(<Teleassistance />);
    expect(screen.queryByRole("link")).toBeNull();
  });
});
