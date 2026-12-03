// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fermerDb } from "@/lib/db/connexion";
import { enregistrerConstantes, listerConstantes } from "./sante";

describe("données de santé", () => {
  beforeEach(() => {
    process.env.DB_PATH = ":memory:";
  });
  afterEach(() => {
    fermerDb();
    delete process.env.DB_PATH;
  });

  it("enregistre les constantes et les relit de la plus récente à la plus ancienne", () => {
    enregistrerConstantes({ frequenceCardiaque: 72, eauLitres: 3, symptomes: [] }, "2026-12-03T08:00:00.000Z");
    enregistrerConstantes({ frequenceCardiaque: 110, eauLitres: 1.5, symptomes: ["nausee", "confusion"] }, "2026-12-03T14:00:00.000Z");
    const [recente, ancienne] = listerConstantes();
    expect(recente).toMatchObject({ frequenceCardiaque: 110, eauLitres: 1.5, symptomes: ["nausee", "confusion"], saisie: "2026-12-03T14:00:00.000Z" });
    expect(ancienne).toMatchObject({ frequenceCardiaque: 72, symptomes: [] });
    expect(listerConstantes(1)).toHaveLength(1);
  });

  it("refuse une valeur hors bornes au niveau de la base", () => {
    expect(() => enregistrerConstantes({ frequenceCardiaque: 500, eauLitres: 1, symptomes: [] }, "2026-12-03T08:00:00.000Z")).toThrow();
  });
});
