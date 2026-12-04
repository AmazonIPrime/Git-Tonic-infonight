// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fermerDb, getDb } from "@/lib/db/connexion";
import { enregistrerConstantes, listerConstantes, obtenirConditions } from "./sante";

const reponse = {
  utc_offset_seconds: 7200,
  daily: {
    time: ["2026-12-03"],
    temperature_2m_max: [34.5],
    temperature_2m_min: [16.8],
    relative_humidity_2m_min: [15],
    relative_humidity_2m_max: [59],
    wind_speed_10m_max: [31],
  },
};
const ici = { lat: 1, lon: 2 };

function brancherMeteo(...reponses: Response[]) {
  const appel = vi.fn();
  for (const r of reponses) appel.mockResolvedValueOnce(r);
  appel.mockRejectedValue(new Error("hors ligne"));
  vi.stubGlobal("fetch", appel);
  return appel;
}

describe("données de santé", () => {
  beforeEach(() => {
    process.env.DB_PATH = ":memory:";
  });
  afterEach(() => {
    fermerDb();
    delete process.env.DB_PATH;
    vi.unstubAllGlobals();
  });

  it("enregistre les constantes et les relit de la plus récente à la plus ancienne", () => {
    enregistrerConstantes({ frequenceCardiaque: 72, eauLitres: 3, symptomes: [] }, "2026-12-03T08:00:00.000Z");
    enregistrerConstantes({ frequenceCardiaque: 110, eauLitres: 1.5, symptomes: ["nausee", "confusion"] }, "2026-12-03T14:00:00.000Z");
    const [recente, ancienne] = listerConstantes();
    expect(recente).toMatchObject({ frequenceCardiaque: 110, eauLitres: 1.5, symptomes: ["nausee", "confusion"], saisie: "2026-12-03T14:00:00.000Z" });
    expect(ancienne).toMatchObject({ frequenceCardiaque: 72, symptomes: [] });
    expect(listerConstantes(1)).toHaveLength(1);
  });

  it("refuse une valeur hors bornes au niveau de la base, sans rien garder", () => {
    expect(() => enregistrerConstantes({ frequenceCardiaque: 500, eauLitres: 1, symptomes: [] }, "2026-12-03T08:00:00.000Z")).toThrow();
    expect(listerConstantes()).toEqual([]);
  });

  it("garde la source du pouls ; une saisie d'avant la mesure par caméra compte comme saisie", () => {
    getDb().prepare("INSERT INTO constantes (saisie, frequence_cardiaque, eau_litres, symptomes) VALUES (?, 70, 2, '')").run("2026-12-03T06:00:00.000Z");
    enregistrerConstantes({ frequenceCardiaque: 72, eauLitres: 3, symptomes: [] }, "2026-12-03T08:00:00.000Z");
    enregistrerConstantes({ frequenceCardiaque: 74, eauLitres: 3, symptomes: [], sourcePouls: "camera" }, "2026-12-03T09:00:00.000Z");
    expect(listerConstantes().map((c) => c.sourcePouls)).toEqual(["camera", "saisie", "saisie"]);
  });

  it("ne renvoie rien sans position, sans réseau ni relevé enregistré", async () => {
    const appel = brancherMeteo();
    expect(await obtenirConditions(null)).toBeNull();
    expect(appel).not.toHaveBeenCalled();
    expect(await obtenirConditions(ici)).toBeNull();
  });

  it("garde le dernier relevé réel quand la source tombe", async () => {
    const appel = brancherMeteo(Response.json(reponse), new Response("", { status: 500 }));
    expect(await obtenirConditions(ici)).toMatchObject({ enDirect: true, position: ici, conditions: { decalageSecondes: 7200 } });
    expect(String(appel.mock.calls[0][0])).toContain("latitude=1&longitude=2&daily=temperature_2m_max");
    expect(String(appel.mock.calls[0][0])).toContain("past_days=3");
    expect(await obtenirConditions({ lat: 9, lon: 9 })).toMatchObject({ enDirect: false, position: ici, positionDemandee: { lat: 9, lon: 9 } });
  });

  it("reprend la dernière position du cockpit", async () => {
    getDb().prepare("INSERT INTO dernier_releve (id, lat, lon, recu, releve) VALUES (1, -24.7, 15.4, 'x', '{}')").run();
    const appel = brancherMeteo(Response.json(reponse));
    expect(await obtenirConditions(null)).toMatchObject({ enDirect: true, position: { lat: -24.7, lon: 15.4 } });
    expect(String(appel.mock.calls[0][0])).toContain("latitude=-24.7&longitude=15.4");
  });
});
