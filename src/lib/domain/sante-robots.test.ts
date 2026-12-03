import { describe, expect, it } from "vitest";
import {
  alertesActives,
  decrire,
  decrireCloture,
  graviteDe,
  lireIdentifiant,
  SERPENT_A_VERIFIER_HEURES,
  trierParGravite,
  validerSignalement,
  type SaisieRobot,
  type SignalementRobot,
  type SignalementRobotDate,
} from "./sante-robots";

const vide: SaisieRobot = { robot: null, type: null, zone: null, gravite: null, etat: null, batterie: null, remarque: null };
const serpent: SaisieRobot = { ...vide, robot: "CH2019", type: "serpent", zone: " nord-est ", gravite: "haute" };
const mule: SaisieRobot = { ...vide, robot: "QrX16", etat: "batterie_faible", batterie: "15", remarque: "" };

let prochainId = 1;
function date(s: SignalementRobot, signale: string, cloture: Pick<SignalementRobotDate, "cloture" | "motif"> = { cloture: null, motif: null }) {
  return { ...s, ...cloture, id: prochainId++, signale } as SignalementRobotDate;
}
const ch = (type: "serpent" | "intrusion_animal" | "autre", gravite: "faible" | "moyenne" | "haute"): SignalementRobot => ({
  robot: "CH2019",
  type,
  zone: "sud",
  gravite,
  remarque: "",
});
const qr = (etat: "operationnel" | "batterie_faible" | "panne" | "retour_camp"): SignalementRobot => ({ robot: "QrX16", etat, batterie: null, remarque: "" });

describe("robots : validation des signalements", () => {
  it("accepte une alerte CH2019 et nettoie la zone", () => {
    expect(validerSignalement(serpent)).toEqual({ robot: "CH2019", type: "serpent", zone: "nord-est", gravite: "haute", remarque: "" });
  });

  it("accepte un état QrX16 avec ou sans niveau de batterie", () => {
    expect(validerSignalement(mule)).toEqual({ robot: "QrX16", etat: "batterie_faible", batterie: 15, remarque: "" });
    expect(validerSignalement({ ...mule, etat: "panne", batterie: "", remarque: "roue bloquée" })).toEqual({
      robot: "QrX16",
      etat: "panne",
      batterie: null,
      remarque: "roue bloquée",
    });
    expect(validerSignalement({ ...mule, batterie: "100" })).toMatchObject({ batterie: 100 });
    expect(validerSignalement({ ...mule, batterie: "0" })).toMatchObject({ batterie: 0 });
  });

  it("refuse un robot, un type, une gravité ou un état inconnu", () => {
    for (const mauvaise of [vide, { ...serpent, robot: "R2D2" }, { ...serpent, type: "lion" }, { ...serpent, gravite: "énorme" }, { ...mule, etat: "en vacances" }]) {
      expect(validerSignalement(mauvaise)).toBeNull();
    }
  });

  it("refuse une zone vide ou trop longue et une remarque trop longue", () => {
    for (const mauvaise of [{ ...serpent, zone: "   " }, { ...serpent, zone: "x".repeat(61) }, { ...serpent, zone: 3 }, { ...mule, remarque: "x".repeat(201) }]) {
      expect(validerSignalement(mauvaise)).toBeNull();
    }
  });

  it("refuse une batterie hors de 0 à 100 ou non entière", () => {
    for (const batterie of ["101", "-1", "12.5", "abc", 50]) {
      expect(validerSignalement({ ...mule, batterie })).toBeNull();
    }
  });

  it("lit l'identifiant d'une alerte à acquitter", () => {
    expect(lireIdentifiant("42")).toBe(42);
    for (const mauvais of [null, "", "0", "-3", "1.5", "abc", 42]) expect(lireIdentifiant(mauvais)).toBeNull();
  });
});

describe("robots : description", () => {
  it("décrit une alerte CH2019 et un état QrX16", () => {
    expect(decrire({ ...ch("intrusion_animal", "moyenne"), remarque: "chacal" })).toBe("CH2019 : intrusion animal, sud, gravité moyenne, chacal");
    expect(decrire({ robot: "QrX16", etat: "retour_camp", batterie: 40, remarque: "" })).toBe("QrX16 : retour au camp en cours, batterie 40 %");
    expect(decrire(qr("operationnel"))).toBe("QrX16 : opérationnel");
  });

  it("décrit la fin d'un signalement", () => {
    const traite = date(ch("autre", "faible"), "2026-12-03T08:00:00.000Z", { cloture: "2026-12-03T09:30:00.000Z", motif: "traite" });
    const remplace = date(qr("panne"), "2026-12-03T08:00:00.000Z", { cloture: "2026-12-03T10:00:00.000Z", motif: "remplace" });
    expect(decrireCloture(traite)).toBe("traité le 2026-12-03 09:30 UTC");
    expect(decrireCloture(remplace)).toBe("remplacé par un état plus récent le 2026-12-03 10:00 UTC");
    expect(decrireCloture(date(qr("panne"), "2026-12-03T08:00:00.000Z"))).toBe("en cours");
  });
});

describe("robots : alertes actives", () => {
  const maintenant = new Date("2026-12-03T12:00:00Z");

  it("démarre vide", () => {
    expect(alertesActives([], maintenant)).toEqual([]);
  });

  it("garde les alertes non clôturées, sans l'état opérationnel de QrX16", () => {
    const signalements = [
      date(qr("operationnel"), "2026-12-03T11:00:00.000Z"),
      date(ch("autre", "faible"), "2026-12-03T10:00:00.000Z", { cloture: "2026-12-03T10:30:00.000Z", motif: "traite" }),
      date(qr("retour_camp"), "2026-12-03T11:30:00.000Z"),
    ];
    expect(alertesActives(signalements, maintenant)).toEqual([
      { id: signalements[2].id, robot: "QrX16", signale: "2026-12-03T11:30:00.000Z", titre: "QrX16 : retour au camp en cours", gravite: "faible", rouge: false, ancienne: false },
    ]);
  });

  it("met en rouge le serpent et la panne et les classe d'abord, puis par gravité, puis par date", () => {
    const signalements = [
      date(ch("intrusion_animal", "haute"), "2026-12-03T11:50:00.000Z"),
      date(qr("panne"), "2026-12-03T09:00:00.000Z"),
      date(ch("serpent", "faible"), "2026-12-03T11:55:00.000Z"),
      date(qr("batterie_faible"), "2026-12-03T11:00:00.000Z"),
      date(ch("autre", "moyenne"), "2026-12-03T11:30:00.000Z"),
    ];
    const alertes = alertesActives(signalements, maintenant);
    expect(alertes.map((a) => [a.titre, a.rouge, a.gravite])).toEqual([
      ["QrX16 : panne", true, "haute"],
      ["CH2019 : serpent, sud, gravité moyenne", true, "moyenne"],
      ["CH2019 : intrusion animal, sud, gravité haute", false, "haute"],
      ["CH2019 : autre, sud, gravité moyenne", false, "moyenne"],
      ["QrX16 : batterie faible", false, "moyenne"],
    ]);
  });

  it("donne au serpent au moins la gravité moyenne, sans baisser une gravité haute", () => {
    expect(graviteDe(ch("serpent", "faible"))).toBe("moyenne");
    expect(graviteDe(ch("serpent", "haute"))).toBe("haute");
    expect(graviteDe(ch("intrusion_animal", "faible"))).toBe("faible");
    expect(graviteDe(qr("operationnel"))).toBeNull();
  });

  it(`marque « ancienne, à vérifier » un serpent non traité depuis plus de ${SERPENT_A_VERIFIER_HEURES} h, sans le supprimer`, () => {
    const vieux = new Date(maintenant.getTime() - (SERPENT_A_VERIFIER_HEURES * 3_600_000 + 60_000)).toISOString();
    const limite = new Date(maintenant.getTime() - SERPENT_A_VERIFIER_HEURES * 3_600_000).toISOString();
    const alertes = alertesActives(
      [date(ch("serpent", "haute"), vieux), date(ch("serpent", "haute"), limite), date(ch("intrusion_animal", "haute"), vieux)],
      maintenant,
    );
    expect(alertes.map((a) => [a.titre.split(",")[0], a.ancienne])).toEqual([
      ["CH2019 : serpent", false],
      ["CH2019 : serpent", true],
      ["CH2019 : intrusion animal", false],
    ]);
    expect(alertes.every((a) => a.gravite === "haute")).toBe(true);
  });

  it("départage deux alertes de même gravité et de même heure par l'ordre de saisie", () => {
    const a = { id: 1, gravite: "haute" as const, rouge: false, signale: "2026-12-03T10:00:00.000Z" };
    const b = { ...a, id: 2 };
    expect(trierParGravite([a, b]).map((x) => x.id)).toEqual([2, 1]);
  });
});
