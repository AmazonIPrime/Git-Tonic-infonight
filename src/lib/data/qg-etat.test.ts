// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { acquitter, enregistrerBattements, enregistrerEvenements, remplacerContacts } from "@/lib/data/qg";
import { obtenirConditions, type ConditionsRecues } from "@/lib/data/sante";
import { enregistrerTrajet } from "@/lib/data/trajet";
import { fermerDb } from "@/lib/db/connexion";
import type { BattementEntrant } from "@/lib/domain/qg-contrat";
import { attendreRecalculChaleur, lireEtatConsolide, VALIDITE_CHALEUR_MS, viderCacheChaleur } from "./qg-etat";

vi.mock("@/lib/data/sante", async (original) => ({ ...(await original<typeof import("@/lib/data/sante")>()), obtenirConditions: vi.fn() }));

const MAINTENANT = new Date("2026-12-04T10:00:00.000Z");
const a = (hhmm: string) => `2026-12-04T${hhmm}:00.000Z`;
const plusTard = (ms: number) => new Date(MAINTENANT.getTime() + ms);
let n = 0;
const battement = (mesureLe: string, lat: number | null = -22.67): BattementEntrant => ({
  id: `battement-${++n}`,
  mesureLe,
  raison: "periodique",
  position: lat === null ? null : { lat, lon: 14.53, precisionM: 9, mesureeLe: mesureLe },
  batterie: { niveau: 0.8, enCharge: false },
  activite: null,
});
/** Relevé météo réel tel que le renvoie obtenirConditions : journée à 45 °C, très sèche (indice de chaleur « danger »). */
const releve: ConditionsRecues = {
  position: { lat: -22.7, lon: 14.5 },
  positionDemandee: { lat: -22.7, lon: 14.5 },
  recu: a("09:00"),
  enDirect: true,
  conditions: {
    decalageSecondes: 7200,
    jours: [{ date: "2026-12-04", temperatureMax: 45, temperatureMin: 20, humiditeMin: 8, humiditeMax: 30, ventMax: 10 }],
  },
};

describe("état consolidé lu en base", () => {
  beforeEach(() => {
    process.env.DB_PATH = ":memory:";
    viderCacheChaleur();
    vi.mocked(obtenirConditions).mockReset();
    vi.mocked(obtenirConditions).mockResolvedValue(null);
  });
  afterEach(async () => {
    await attendreRecalculChaleur();
    fermerDb();
    delete process.env.DB_PATH;
    vi.restoreAllMocks();
  });

  it("base vide : à surveiller, sans chaleur ni trajet", async () => {
    const etat = await lireEtatConsolide(MAINTENANT);
    expect(etat).toMatchObject({ statut: "surveiller", constats: [{ cle: "aucun:donnee" }], chaleur: null, trajet: null, contacts: { liste: [], misAJourLe: null } });
    expect(obtenirConditions).toHaveBeenCalledWith(null);
  });

  it("assemble téléphone, trace, SOS, prise en charge, contacts et dernier trajet planifié", async () => {
    enregistrerBattements([battement("2026-12-04T02:00:00.000Z", -22.0), battement(a("09:00"), -22.1), battement(a("09:30"), -22.2), battement(a("09:55"), null)], MAINTENANT);
    enregistrerEvenements(
      [
        { id: "checkin-0001", type: "checkin", date: a("09:50"), position: null },
        { id: "sos-000001", type: "sos", date: a("09:52"), position: { lat: -22.3, lon: 14.5, precisionM: null, mesureeLe: a("09:51") } },
      ],
      MAINTENANT,
    );
    acquitter("sos:2", "Buzz", plusTard(-60_000));
    remplacerContacts([{ nom: "Léa", telephone: "0612345678" }], MAINTENANT);
    enregistrerTrajet("Ancien", [{ lat: -22.5, lon: 14.5, altitude: null }]);
    enregistrerTrajet("Dunes", [{ lat: -22.6, lon: 14.5, altitude: 10 }, { lat: -22.61, lon: 14.52, altitude: 12 }]);

    const etat = await lireEtatConsolide(MAINTENANT);
    expect(etat.statut).toBe("alerte");
    expect(etat.constats[0]).toMatchObject({ cle: "sos:2", acquittement: { par: "Buzz" } });
    expect(etat.alerteNonAcquittee).toBe(false);
    expect(etat.position).toEqual({ lat: -22.3, lon: 14.5, precisionM: null, mesureeLe: a("09:51") });
    expect(etat.trace.map((p) => p.lat)).toEqual([-22.1, -22.2]);
    expect(etat.telephone).toMatchObject({ dernierBattement: a("09:55"), minutesDepuisBattement: 5, batterie: { niveau: 0.8, enCharge: false } });
    expect(etat.trajet).toMatchObject({ nom: "Dunes", points: [{ lat: -22.6, lon: 14.5 }, { lat: -22.61, lon: 14.52 }] });
    expect(etat.contacts).toEqual({ liste: [{ nom: "Léa", telephone: "0612345678" }], misAJourLe: MAINTENANT.toISOString() });
    expect(etat.dernierSigne).toMatchObject({ type: "checkin", date: a("09:50") });
    expect(etat.journal.map((j) => j.type)).toEqual(["acquittement", "sos", "checkin"]);
    expect(obtenirConditions).toHaveBeenCalledWith({ lat: -22.3, lon: 14.5 });
  });

  it("garde le dernier battement même vieux de plus de 6 h, et les SOS ouverts au-delà des 50 derniers événements", async () => {
    enregistrerBattements([battement(a("01:00"))], MAINTENANT);
    enregistrerEvenements([{ id: "sos-ancien-1", type: "sos", date: a("01:00"), position: null }], MAINTENANT);
    for (let paquet = 0; paquet < 3; paquet++) {
      const evenements = Array.from({ length: 20 }, (_, i) => ({ id: `annule-${paquet}-${i}-x`, type: "chute_annulee" as const, date: a(`0${2 + paquet}:${String(i).padStart(2, "0")}`), position: null }));
      enregistrerEvenements(evenements, MAINTENANT);
    }
    const etat = await lireEtatConsolide(MAINTENANT);
    expect(etat.telephone.dernierBattement).toBe(a("01:00"));
    expect(etat.trace).toEqual([]);
    expect(etat.constats.map((c) => c.cle)).toContain("sos:1");
  });

  it("relit fidèlement pause, annulation ciblée, chute close et batterie sans état de charge", async () => {
    enregistrerBattements([{ ...battement(a("09:58")), batterie: { niveau: 0.1, enCharge: null } }], MAINTENANT);
    enregistrerEvenements(
      [
        { id: "chute-00001", type: "chute", date: a("09:00"), position: null },
        { id: "checkin-0002", type: "checkin", date: a("09:01"), position: null },
        { id: "sos-0000002", type: "sos", date: a("09:02"), position: null },
        { id: "annule-0001", type: "sos_annule", date: a("09:03"), position: null, cible: "sos-0000002" },
        { id: "pause-00001", type: "pause", date: a("09:04"), position: null, jusqua: a("15:00") },
      ],
      MAINTENANT,
    );
    const etat = await lireEtatConsolide(MAINTENANT);
    expect(etat.telephone).toMatchObject({ batterie: { niveau: 0.1, enCharge: null }, pause: { depuis: a("09:04"), jusqua: a("15:00") } });
    expect(etat.journal.find((j) => j.type === "chute")).toMatchObject({ clos: { le: a("09:01"), par: "explorateur" }, idEvenement: null });
    expect(etat.journal.find((j) => j.type === "sos")).toMatchObject({ clos: { le: a("09:03"), par: "explorateur" } });
    expect(etat.constats.map((c) => c.cle)).toEqual([`pause:${a("09:04")}`, `batterie:${a("09:58")}`]);
  });

  it("n'attend jamais la météo : renvoie tout de suite, un seul recalcul en vol", async () => {
    vi.mocked(obtenirConditions).mockReturnValue(new Promise(() => {}));
    expect((await lireEtatConsolide(MAINTENANT)).chaleur).toBeNull();
    expect((await lireEtatConsolide(MAINTENANT)).chaleur).toBeNull();
    expect(obtenirConditions).toHaveBeenCalledOnce();
    viderCacheChaleur();
  });

  it("calcule le risque avec la météo en cache, la redemande au bout de 15 min ou dans une autre zone", async () => {
    vi.mocked(obtenirConditions).mockResolvedValue(releve);
    enregistrerBattements([battement(a("09:58"))], MAINTENANT);
    await lireEtatConsolide(MAINTENANT);
    await attendreRecalculChaleur();
    const etat = await lireEtatConsolide(plusTard(60_000));
    expect(etat.chaleur).toMatchObject({ niveau: "élevé", reporter: true, calculeLe: plusTard(60_000).toISOString() });
    expect(etat.constats.map((c) => c.cle)).toContain("chaleur:2026-12-04");
    expect(obtenirConditions).toHaveBeenCalledOnce();

    await lireEtatConsolide(plusTard(VALIDITE_CHALEUR_MS));
    await attendreRecalculChaleur();
    expect(obtenirConditions).toHaveBeenCalledTimes(2);

    enregistrerBattements([battement(a("10:01"), -23.5)], plusTard(VALIDITE_CHALEUR_MS));
    vi.mocked(obtenirConditions).mockReturnValue(new Promise(() => {}));
    const ailleurs = await lireEtatConsolide(plusTard(VALIDITE_CHALEUR_MS + 1000));
    expect(ailleurs.chaleur?.niveau).toBe("élevé");
    expect(obtenirConditions).toHaveBeenLastCalledWith({ lat: -23.5, lon: 14.53 });
    viderCacheChaleur();
  });

  it("survit à un recalcul de la météo en erreur", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(obtenirConditions).mockRejectedValue(new Error("réseau"));
    expect((await lireEtatConsolide(MAINTENANT)).chaleur).toBeNull();
    await attendreRecalculChaleur();
    expect(console.error).toHaveBeenCalledOnce();
  });
});
