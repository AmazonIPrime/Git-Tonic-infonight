// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fermerDb, getDb } from "@/lib/db/connexion";
import type { SignalementRobot } from "@/lib/domain/sante-robots";
import { acquitterAlerte, alertesRobotsActives, dernierEtatQrX16, enregistrerSignalement, historiqueRobots } from "./sante-robots";

const serpent: SignalementRobot = { robot: "CH2019", type: "serpent", zone: "nord-est", gravite: "haute", remarque: "" };
const panne: SignalementRobot = { robot: "QrX16", etat: "panne", batterie: 12, remarque: "roue bloquée" };
const enMarche: SignalementRobot = { robot: "QrX16", etat: "operationnel", batterie: null, remarque: "" };
const heure = (h: number) => `2026-12-03T${String(h).padStart(2, "0")}:00:00.000Z`;

describe("données des robots", () => {
  beforeEach(() => {
    process.env.DB_PATH = ":memory:";
  });
  afterEach(() => {
    fermerDb();
    delete process.env.DB_PATH;
  });

  it("démarre vide", () => {
    expect(alertesRobotsActives()).toEqual([]);
    expect(historiqueRobots()).toEqual([]);
    expect(dernierEtatQrX16()).toBeNull();
  });

  it("relit les alertes actives, la plus grave d'abord, avec leur heure", () => {
    enregistrerSignalement({ ...serpent, type: "intrusion_animal", gravite: "moyenne" }, heure(9));
    enregistrerSignalement(serpent, heure(10));
    enregistrerSignalement(panne, heure(11));
    const alertes = alertesRobotsActives(new Date(heure(15)));
    expect(alertes.map((a) => [a.titre, a.signale, a.rouge, a.ancienne])).toEqual([
      ["QrX16 : panne, batterie 12 %, roue bloquée", heure(11), true, false],
      ["CH2019 : serpent, nord-est, gravité haute", heure(10), true, true],
      ["CH2019 : intrusion animal, nord-est, gravité moyenne", heure(9), false, false],
    ]);
  });

  it("acquitte une alerte une seule fois et la passe dans l'historique", () => {
    enregistrerSignalement(serpent, heure(10));
    const [alerte] = alertesRobotsActives();
    expect(acquitterAlerte(alerte.id, heure(11))).toBe(true);
    expect(acquitterAlerte(alerte.id, heure(12))).toBe(false);
    expect(acquitterAlerte(999, heure(12))).toBe(false);
    expect(alertesRobotsActives()).toEqual([]);
    expect(historiqueRobots()).toEqual([{ ...serpent, id: alerte.id, signale: heure(10), cloture: heure(11), motif: "traite" }]);
  });

  it("remplace l'état ouvert de QrX16 par le nouvel état et garde le dernier état connu", () => {
    enregistrerSignalement(panne, heure(8));
    enregistrerSignalement(serpent, heure(9));
    enregistrerSignalement(enMarche, heure(10));
    expect(alertesRobotsActives().map((a) => a.robot)).toEqual(["CH2019"]);
    expect(historiqueRobots()).toMatchObject([{ etat: "panne", batterie: 12, cloture: heure(10), motif: "remplace" }]);
    expect(dernierEtatQrX16()).toMatchObject({ ...enMarche, signale: heure(10), cloture: null, motif: null });
  });

  it("refuse d'acquitter l'état opérationnel de QrX16, qui n'est pas une alerte", () => {
    enregistrerSignalement(enMarche, heure(10));
    const etat = dernierEtatQrX16();
    expect(etat && acquitterAlerte(etat.id, heure(11))).toBe(false);
    expect(dernierEtatQrX16()).toMatchObject({ cloture: null, motif: null });
    expect(historiqueRobots()).toEqual([]);
  });

  it("limite l'historique aux plus récentes", () => {
    for (let h = 1; h <= 12; h++) enregistrerSignalement({ ...panne, batterie: h }, heure(h));
    const historique = historiqueRobots();
    expect(historique).toHaveLength(10);
    expect(historique[0]).toMatchObject({ batterie: 11, cloture: heure(12) });
    expect(dernierEtatQrX16()).toMatchObject({ batterie: 12 });
  });

  it("refuse en base un signalement incohérent sans rien enregistrer", () => {
    enregistrerSignalement(panne, heure(8));
    expect(() => enregistrerSignalement({ ...panne, batterie: 300 }, heure(9))).toThrow();
    expect(dernierEtatQrX16()).toMatchObject({ batterie: 12, cloture: null });
    expect(() =>
      getDb().prepare("INSERT INTO signalements_robots (robot, signale, etat, type) VALUES ('QrX16', 'x', 'panne', 'serpent')").run(),
    ).toThrow();
  });
});
