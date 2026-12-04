// @vitest-environment node
import { refresh } from "next/cache";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listerRelances, listerSignesVie, listerTests } from "@/lib/data/qg";
import { fermerDb, getDb } from "@/lib/db/connexion";
import { ECART_RELEVES_MOUVEMENT_MS, INTENSITE_MAX } from "@/lib/domain/qg";
import {
  acquitterAlerteQg,
  annulerChute,
  annulerSos,
  cloreEvenementQg,
  declencherSos,
  envoyerTestVigilance,
  signalerBienEtre,
  signalerChute,
  signalerMouvement,
  signalerRelanceSansReponse,
} from "./actions";

vi.mock("next/cache", () => ({ refresh: vi.fn() }));

describe("actions du QG", () => {
  beforeEach(() => {
    process.env.DB_PATH = ":memory:";
    vi.mocked(refresh).mockClear();
  });
  afterEach(() => {
    fermerDb();
    delete process.env.DB_PATH;
    vi.useRealTimers();
  });

  it("enregistre un check-in", async () => {
    await signalerBienEtre();
    expect(listerSignesVie()).toMatchObject([{ type: "checkin", intensite: null }]);
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("enregistre un test en recalculant le niveau", async () => {
    expect(await envoyerTestVigilance([300, 700, 650], 0)).toBe(true);
    expect(listerTests()).toMatchObject([{ tempsMedianMs: 650, fauxDeparts: 0, niveau: "degradee" }]);
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("refuse un test incohérent", async () => {
    expect(await envoyerTestVigilance("vite", 0)).toBe(false);
    expect(listerTests()).toEqual([]);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("enregistre un mouvement réel et refuse une valeur invalide", async () => {
    expect(await signalerMouvement(3.2)).toBe(true);
    expect(await signalerMouvement(Number.NaN)).toBe(false);
    expect(listerSignesVie()).toMatchObject([{ type: "mouvement", intensite: 3.2 }]);
  });

  it("n'enregistre pas deux mouvements rapprochés, même sans le téléphone", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-03T22:00:00Z"));
    await signalerMouvement(3);
    vi.setSystemTime(new Date(Date.now() + ECART_RELEVES_MOUVEMENT_MS - 1000));
    expect(await signalerMouvement(4)).toBe(true);
    expect(listerSignesVie()).toHaveLength(1);
    vi.setSystemTime(new Date(Date.now() + 1000));
    await signalerMouvement(5);
    expect(listerSignesVie()).toHaveLength(2);
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("plafonne une chute violente au lieu de la rejeter", async () => {
    expect(await signalerMouvement(900)).toBe(true);
    expect(listerSignesVie()).toMatchObject([{ type: "mouvement", intensite: INTENSITE_MAX }]);
  });

  it("signale une relance sans réponse une seule fois, jusqu'au prochain check-in, mouvements ou pas", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const a = (hhmmss: string) => vi.setSystemTime(new Date(`2026-12-03T${hhmmss}Z`));
    a("22:00:00");
    await signalerRelanceSansReponse();
    a("22:00:10");
    await signalerRelanceSansReponse();
    expect(listerRelances()).toHaveLength(1);
    a("22:00:20");
    await signalerMouvement(3);
    await signalerRelanceSansReponse();
    expect(listerRelances()).toHaveLength(1);
    a("22:01:00");
    await signalerBienEtre();
    a("22:30:00");
    await signalerRelanceSansReponse();
    expect(listerRelances().map((r) => r.date)).toEqual(["2026-12-03T22:30:00.000Z", "2026-12-03T22:00:00.000Z"]);
    expect(listerSignesVie().map((s) => s.type)).toEqual(["checkin", "mouvement"]);
    expect(refresh).toHaveBeenCalledTimes(6);
  });

  describe("télé-assistance", () => {
    const evenements = () => getDb().prepare("SELECT id_client, type, clos_le, clos_par FROM evenements_qg ORDER BY id").all();
    const entree = (id: string) => ({ id, date: new Date().toISOString(), position: null });

    it("le check-in passe par les événements et clôt une chute restée sans réponse", async () => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date("2026-12-04T10:00:00Z"));
      expect(await signalerChute(entree("chute-0001"))).toBe(true);
      vi.setSystemTime(new Date("2026-12-04T10:01:00Z"));
      await signalerBienEtre();
      expect(evenements()).toMatchObject([
        { id_client: "chute-0001", type: "chute", clos_le: "2026-12-04T10:01:00.000Z", clos_par: "explorateur" },
        { type: "checkin" },
      ]);
    });

    it("impose le type de chaque action, quel que soit celui envoyé", async () => {
      expect(await declencherSos({ ...entree("sos-00001"), type: "checkin" })).toBe(true);
      expect(await annulerChute(entree("annule-01"))).toBe(true);
      expect(await annulerSos({ ...entree("annule-02"), cible: "sos-00001" })).toBe(true);
      expect(evenements()).toMatchObject([
        { id_client: "sos-00001", type: "sos", clos_par: "explorateur" },
        { type: "chute_annulee" },
        { type: "sos_annule" },
      ]);
      expect(listerSignesVie()).toEqual([]);
      expect(refresh).toHaveBeenCalledTimes(3);
    });

    it.each([null, "sos", { id: "?", date: "2026-12-04T10:00:00Z" }])("refuse une entrée invalide (%s)", async (v) => {
      expect(await declencherSos(v)).toBe(false);
      expect(evenements()).toEqual([]);
      expect(refresh).not.toHaveBeenCalled();
    });

    it("acquitte une alerte avec le nom de l'opérateur, refuse une clé ou un nom invalides", async () => {
      expect(await acquitterAlerteQg("sos:1", " Buzz ")).toBe(true);
      expect(await acquitterAlerteQg("pirate:1", "Buzz")).toBe(false);
      expect(await acquitterAlerteQg("sos:2", "")).toBe(false);
      expect(getDb().prepare("SELECT cle, par FROM acquittements_qg").all()).toEqual([{ cle: "sos:1", par: "Buzz" }]);
      expect(refresh).toHaveBeenCalledOnce();
    });

    it("clôt un SOS depuis le QG une seule fois", async () => {
      await declencherSos(entree("sos-00002"));
      vi.mocked(refresh).mockClear();
      expect(await cloreEvenementQg(1, "Buzz")).toBe(true);
      expect(await cloreEvenementQg(1, "Buzz")).toBe(false);
      expect(refresh).toHaveBeenCalledOnce();
      expect(evenements()).toMatchObject([{ clos_par: "Buzz" }]);
    });

    it.each([[0, "Buzz"], [1.5, "Buzz"], ["1", "Buzz"], [1, null]])("refuse de clore avec %s, %s", async (id, par) => {
      await declencherSos(entree("sos-00003"));
      expect(await cloreEvenementQg(id, par)).toBe(false);
    });
  });
});
