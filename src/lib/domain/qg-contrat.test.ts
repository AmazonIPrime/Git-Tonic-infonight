import { describe, expect, it } from "vitest";
import { BORNES_ENVOI, CADENCE_BATTEMENT, INTERVALLE_ETAT_QG_MS, RAISONS_BATTEMENT, TYPES_EVENEMENT } from "./qg-contrat";

describe("contrat de la télé-assistance", () => {
  it("borne les envois du téléphone de façon cohérente", () => {
    expect(BORNES_ENVOI.idClientMin).toBeLessThan(BORNES_ENVOI.idClientMax);
    expect(BORNES_ENVOI.battementsParRequete).toBeGreaterThan(BORNES_ENVOI.evenementsParRequete);
    expect(BORNES_ENVOI.ageMaxJours).toBeGreaterThanOrEqual(7);
  });

  it("bat plus souvent que le seuil d'inactivité du QG et rafraîchit le QG plus vite que le battement", () => {
    expect(CADENCE_BATTEMENT.intervalleMs).toBeLessThanOrEqual(5 * 60_000);
    expect(INTERVALLE_ETAT_QG_MS).toBeLessThan(CADENCE_BATTEMENT.intervalleMs);
    expect(CADENCE_BATTEMENT.batterieFaible).toBeGreaterThan(0);
  });

  it("liste les raisons de battement et les types d'événement sans doublon", () => {
    expect(new Set(RAISONS_BATTEMENT).size).toBe(RAISONS_BATTEMENT.length);
    expect(new Set(TYPES_EVENEMENT).size).toBe(TYPES_EVENEMENT.length);
    expect(TYPES_EVENEMENT).toContain("sos");
  });
});
