// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { alertesRobotsActives, enregistrerSignalement } from "@/lib/data/sante-robots";
import { fermerDb } from "@/lib/db/connexion";
import { erreursArguments } from "./arguments";
import { ErreurOutil } from "./commun";
import { OUTILS_ROBOTS } from "./outils-robots";

const contexte = { jeton: "jeton-de-test-assez-long" };

function appeler(nom: string, args: Record<string, unknown> = {}) {
  const outil = OUTILS_ROBOTS.find((o) => o.name === nom)!;
  expect(erreursArguments(args, outil.inputSchema)).toEqual([]);
  return outil.executer(args, contexte);
}

function signalerSerpent(zone = "nord du camp") {
  enregistrerSignalement({ robot: "CH2019", type: "serpent", zone, gravite: "haute", remarque: "" }, new Date().toISOString());
  return alertesRobotsActives()[0].id;
}

describe("outils MCP des robots", () => {
  beforeEach(() => {
    process.env.DB_PATH = ":memory:";
  });
  afterEach(() => {
    fermerDb();
    delete process.env.DB_PATH;
  });

  it("liste les alertes actives, la plus grave d'abord, avec les textes saisis nettoyés", async () => {
    expect(await appeler("consulter_alertes_robots")).toMatchObject({ nombreRouges: 0, alertes: [] });
    enregistrerSignalement({ robot: "QrX16", etat: "batterie_faible", batterie: 15, remarque: "" }, new Date().toISOString());
    signalerSerpent("tente‮ sud");
    const { alertes, nombreRouges } = await appeler("consulter_alertes_robots");
    expect(nombreRouges).toBe(1);
    expect(alertes).toMatchObject([{ robot: "CH2019", rouge: true }, { robot: "QrX16", rouge: false }]);
    expect((alertes as { titre: string }[])[0].titre).toContain("tente  sud");
  });

  it("n'acquitte rien sans confirmation, puis acquitte après l'aperçu", async () => {
    const id = signalerSerpent();
    const apercu = await appeler("acquitter_alerte_robot", { id });
    expect(apercu).toMatchObject({ acquittee: false, alerte: { id, robot: "CH2019" } });
    expect(alertesRobotsActives()).toHaveLength(1);
    await expect(
      appeler("acquitter_alerte_robot", { id, confirmer: true, codeConfirmation: "0000000000000000" }),
    ).rejects.toThrow(/Confirmation refusée/);
    expect(await appeler("acquitter_alerte_robot", { id, confirmer: true, codeConfirmation: apercu.codeConfirmation })).toEqual({
      acquittee: true,
      id,
    });
    expect(alertesRobotsActives()).toHaveLength(0);
    await expect(
      appeler("acquitter_alerte_robot", { id, confirmer: true, codeConfirmation: apercu.codeConfirmation }),
    ).rejects.toThrow(/Aucune alerte robot active/);
  });

  it.each([0, -1, 1.5, 999])("refuse un id sans alerte active : %s", async (id) => {
    signalerSerpent();
    await expect(appeler("acquitter_alerte_robot", { id })).rejects.toThrow(ErreurOutil);
  });

  it("annonce l'acquittement comme une action destructrice", () => {
    const acquitter = OUTILS_ROBOTS.find((o) => o.name === "acquitter_alerte_robot")!;
    expect(acquitter.annotations).toMatchObject({ readOnlyHint: false, destructiveHint: true });
  });
});
