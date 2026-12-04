// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fermerDb } from "@/lib/db/connexion";
import { ajouterProtocole } from "@/lib/data/protocoles";
import { enregistrerSignalement } from "@/lib/data/sante-robots";
import { enregistrerConstantes } from "@/lib/data/sante";
import { enregistrerTrajet } from "@/lib/data/trajet";
import { lireContexteCockpit } from "./cockpit-contexte";

const MAINTENANT = new Date("2026-12-04T08:00:00Z");

describe("contexte du cockpit", () => {
  beforeEach(() => {
    process.env.DB_PATH = ":memory:";
  });
  afterEach(() => {
    fermerDb();
    delete process.env.DB_PATH;
  });

  it("est vide sans rien d'enregistré", () => {
    expect(lireContexteCockpit(MAINTENANT)).toEqual({ robots: [], protocoles: [], constantes: undefined, trajet: null });
  });

  it("lit les alertes de robots, les protocoles en service, les dernières constantes et le dernier trajet", () => {
    enregistrerSignalement({ robot: "CH2019", type: "serpent", zone: "nord", gravite: "haute", remarque: "" }, "2026-12-04T06:00:00Z");
    const actif = ajouterProtocole({ nom: "Filtre", categorie: "eau", periodiciteJours: 1, etapes: [{ libelle: "Vérifier", critere: null }] }, "2026-12-01T08:00:00Z");
    enregistrerConstantes({ frequenceCardiaque: 72, eauLitres: 2, symptomes: [], sourcePouls: "saisie" }, "2026-12-04T07:00:00Z");
    enregistrerTrajet("Ancien", [{ lat: -24.7, lon: 15.4, altitude: null }, { lat: -24.71, lon: 15.4, altitude: null }]);
    const recent = enregistrerTrajet("Camp", [{ lat: -24.7, lon: 15.4, altitude: null }, { lat: -24.7, lon: 15.41, altitude: null }]);

    const contexte = lireContexteCockpit(MAINTENANT);
    expect(contexte.robots).toHaveLength(1);
    expect(contexte.protocoles.map((p) => p.id)).toEqual([actif]);
    expect(contexte.constantes).toMatchObject({ frequenceCardiaque: 72, eauLitres: 2 });
    expect(contexte.trajet).toMatchObject({ id: recent, nom: "Camp" });
    expect(contexte.trajet?.distanceM).toBeGreaterThan(900);
    expect(contexte.trajet?.dureeH).toBeGreaterThan(0);
  });
});
