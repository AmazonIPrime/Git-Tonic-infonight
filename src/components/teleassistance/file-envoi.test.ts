import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BattementEntrant } from "@/lib/domain/qg-contrat";
import {
  CLE_DERNIER_ENVOI,
  CLE_FILE,
  enAttente,
  envoyerBattement,
  envoyerEvenement,
  magasinEchec,
  magasinFile,
  mettreEnFile,
  viderFile,
} from "./file-envoi";

type Corps = { battements?: { id: string }[]; evenements?: { id: string }[] };
type Appel = { url: string; corps: Corps };

let appels: Appel[] = [];
/** Réponse du faux serveur à chaque requête (par défaut : tout est accepté). */
let repondre: (appel: Appel) => Promise<{ ok: boolean; status: number; redirected?: boolean; json: () => Promise<unknown> }>;

function accepterTout(appel: Appel) {
  const ids = [...(appel.corps.battements ?? []), ...(appel.corps.evenements ?? [])].map((e) => e.id);
  return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ acceptes: ids, refuses: [] }) });
}

function battement(id: string): BattementEntrant {
  return { id, mesureLe: "2026-12-04T02:00:00.000Z", raison: "periodique", position: null, batterie: null, activite: null };
}

const idsEnFile = () => magasinFile.lire().map((e) => e.donnee.id);

describe("file d'envoi hors ligne du téléphone", () => {
  beforeEach(() => {
    appels = [];
    repondre = accepterTout;
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string, init: RequestInit) => {
        const appel = { url, corps: JSON.parse(String(init.body)) as Corps };
        appels.push(appel);
        return repondre(appel);
      }),
    );
  });
  afterEach(async () => {
    await viderFile();
    localStorage.clear();
    magasinEchec.ecrire(false);
    vi.unstubAllGlobals();
  });

  it("envoie un événement par la route HTTP, avec son id et son heure d'origine, puis le retire", async () => {
    const id = envoyerEvenement("checkin", { date: Date.parse("2026-12-04T01:00:00.000Z") });
    expect(enAttente(id)).toBe(true);
    await viderFile();
    expect(appels).toHaveLength(1);
    expect(appels[0].url).toBe("/api/qg/evenement");
    expect(appels[0].corps).toEqual({ evenements: [{ id, type: "checkin", date: "2026-12-04T01:00:00.000Z", position: null }] });
    expect(enAttente(id)).toBe(false);
    expect(Number(localStorage.getItem(CLE_DERNIER_ENVOI))).toBeGreaterThan(0);
  });

  it("joint la fin d'une pause et la cible d'une annulation", async () => {
    envoyerEvenement("pause", { jusqua: "2026-12-04T06:00:00.000Z" });
    envoyerEvenement("sos_annule", { cible: "abcdef12" });
    await viderFile();
    const evenements = appels.flatMap((a) => a.corps.evenements ?? []);
    expect(evenements[0]).toMatchObject({ type: "pause", jusqua: "2026-12-04T06:00:00.000Z" });
    expect(evenements.at(-1)).toMatchObject({ type: "sos_annule", cible: "abcdef12" });
  });

  it("garde tout hors ligne, le dit, et vide la file au retour du réseau", async () => {
    repondre = () => Promise.reject(new TypeError("Failed to fetch"));
    envoyerBattement(battement("b-0000001"));
    envoyerEvenement("sos");
    await viderFile();
    expect(idsEnFile()).toHaveLength(2);
    expect(magasinEchec.lire()).toBe(true);
    expect(JSON.parse(localStorage.getItem(CLE_FILE) ?? "[]")).toHaveLength(2);
    repondre = accepterTout;
    await viderFile();
    expect(idsEnFile()).toEqual([]);
    expect(magasinEchec.lire()).toBe(false);
    // Le SOS passe avant le battement en retard.
    expect(appels.at(-2)?.url).toBe("/api/qg/evenement");
    expect(appels.at(-1)?.url).toBe("/api/qg/battement");
  });

  it("garde tout sur une panne du serveur ou une route absente (ancien déploiement)", async () => {
    repondre = () => Promise.resolve({ ok: false, status: 503, json: () => Promise.resolve({}) });
    await mettreEnFile({ route: "battement", donnee: battement("b-0000001") });
    expect(idsEnFile()).toEqual(["b-0000001"]);
    repondre = () => Promise.resolve({ ok: false, status: 404, json: () => Promise.resolve({}) });
    await viderFile();
    expect(idsEnFile()).toEqual(["b-0000001"]);
  });

  it("jette un paquet refusé en bloc (400, 413), qui bloquerait sinon la file pour toujours", async () => {
    repondre = () => Promise.resolve({ ok: false, status: 400, json: () => Promise.resolve({ erreur: "corps invalide" }) });
    await mettreEnFile({ route: "battement", donnee: battement("b-0000001") });
    expect(idsEnFile()).toEqual([]);
    repondre = () => Promise.resolve({ ok: false, status: 413, json: () => Promise.resolve({}) });
    await mettreEnFile({ route: "battement", donnee: battement("b-0000002") });
    expect(idsEnFile()).toEqual([]);
  });

  it("garde tout sur une réponse 200 illisible ou venue d'une redirection (portail captif, page de connexion)", async () => {
    repondre = () => Promise.resolve({ ok: true, status: 200, json: () => Promise.reject(new SyntaxError("pas du JSON")) });
    await mettreEnFile({ route: "evenement", donnee: { id: "e-0000001", type: "sos", date: "2026-12-04T02:00:00.000Z", position: null } });
    expect(idsEnFile()).toEqual(["e-0000001"]);
    repondre = () => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ autre: true }) });
    await viderFile();
    expect(idsEnFile()).toEqual(["e-0000001"]);
    repondre = (appel) => accepterTout(appel).then((r) => ({ ...r, redirected: true }));
    await viderFile();
    expect(idsEnFile()).toEqual(["e-0000001"]);
    expect(magasinEchec.lire()).toBe(true);
  });

  it("ne retire que les ids cités par le serveur, plus ceux dont le format ne sera jamais cité", async () => {
    repondre = () => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ acceptes: [1, "b-0000001"], refuses: ["b-0000002"] }) });
    envoyerBattement(battement("b-0000001"));
    envoyerBattement(battement("b-0000002"));
    envoyerBattement(battement("b-0000003"));
    envoyerBattement(battement("court"));
    await viderFile();
    expect(idsEnFile()).toEqual(["b-0000003"]);
  });

  it("n'envoie qu'un vidage à la fois et garde ce qui arrive pendant l'envoi", async () => {
    let liberer: () => void = () => undefined;
    repondre = (appel) =>
      new Promise((ok) => {
        liberer = () => void accepterTout(appel).then(ok);
      });
    const premier = mettreEnFile({ route: "battement", donnee: battement("b-0000001") });
    const second = viderFile();
    envoyerBattement(battement("b-0000002"));
    expect(appels).toHaveLength(1);
    liberer();
    await vi.waitFor(() => expect(appels).toHaveLength(2));
    liberer();
    await Promise.all([premier, second]);
    expect(idsEnFile()).toEqual([]);
  });

  it("ignore une file abîmée dans le stockage", () => {
    localStorage.setItem(CLE_FILE, "{pas du json");
    expect(magasinFile.lire()).toEqual([]);
    localStorage.setItem(CLE_FILE, JSON.stringify([{ route: "autre" }, { route: "battement", donnee: battement("b-0000001") }, 3]));
    expect(idsEnFile()).toEqual(["b-0000001"]);
    localStorage.setItem(CLE_FILE, JSON.stringify({ pas: "une liste" }));
    expect(magasinFile.lire()).toEqual([]);
  });
});
