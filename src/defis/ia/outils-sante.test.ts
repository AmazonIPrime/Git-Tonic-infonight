// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { enregistrerConstantes } from "@/lib/data/sante";
import { fermerDb } from "@/lib/db/connexion";
import { erreursArguments } from "./arguments";
import { ErreurOutil } from "./commun";
import { OUTILS_SANTE } from "./outils-sante";

const contexte = { jeton: "jeton-de-test-assez-long" };
const outil = OUTILS_SANTE.find((o) => o.name === "evaluer_risque_chaleur")!;

function evaluer(args: Record<string, unknown> = {}) {
  expect(erreursArguments(args, outil.inputSchema)).toEqual([]);
  return outil.executer(args, contexte);
}

/** Réponse Open-Meteo de test : un jour chaud et sec à la position demandée. */
const reponse = {
  utc_offset_seconds: 3600,
  daily: {
    time: ["2026-12-03"],
    temperature_2m_max: [43],
    temperature_2m_min: [18],
    relative_humidity_2m_min: [10],
    relative_humidity_2m_max: [40],
    wind_speed_10m_max: [20],
  },
};
const ici = { lat: -24.73, lon: 15.34 };

describe("outil evaluer_risque_chaleur", () => {
  beforeEach(() => {
    process.env.DB_PATH = ":memory:";
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-03T10:00:00Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    fermerDb();
    delete process.env.DB_PATH;
  });

  it("ne conclut pas sans position ni relevé, sans rien inventer", async () => {
    const appel = vi.fn();
    vi.stubGlobal("fetch", appel);
    const resultat = await evaluer();
    expect(appel).not.toHaveBeenCalled();
    expect(resultat).toMatchObject({ risque: { niveau: null, reporter: false }, jour: null, releve: null, constantes: null });
  });

  it("croise les conditions réelles du jour et les dernières constantes, comme la page Santé", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(reponse)));
    enregistrerConstantes({ frequenceCardiaque: 125, eauLitres: 1, symptomes: ["confusion"] }, "2026-12-03T09:00:00.000Z");
    const resultat = await evaluer(ici);
    expect(resultat).toMatchObject({
      risque: { niveau: "critique", reporter: true },
      jour: { date: "2026-12-03", temperatureMax: 43 },
      releve: { position: ici, enDirect: true },
      constantes: { saisie: "2026-12-03T09:00:00.000Z", frequenceCardiaque: 125 },
    });
    expect((resultat.risque as { facteurs: unknown[] }).facteurs.length).toBeGreaterThan(0);
  });

  it("ignore des constantes trop anciennes et le signale comme donnée manquante", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(reponse)));
    enregistrerConstantes({ frequenceCardiaque: 70, eauLitres: 3, symptomes: [] }, "2026-12-01T09:00:00.000Z");
    const resultat = await evaluer(ici);
    expect(resultat.constantes).toBeNull();
    expect((resultat.risque as { manquantes: string[] }).manquantes.length).toBeGreaterThan(0);
  });

  it.each([{ lat: 10 }, { lon: 10 }, { lat: 91, lon: 0 }])("refuse une position incomplète ou hors bornes %o", async (args) => {
    await expect(evaluer(args)).rejects.toThrow(ErreurOutil);
  });
});
