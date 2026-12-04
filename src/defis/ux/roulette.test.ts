import { describe, expect, it } from "vitest";
import type { Alea } from "./beta";
import {
  evaluer,
  lancerRoulette,
  poidsProximite,
  raisonRejet,
  type Contraintes,
  type Destination,
  type Evaluation,
} from "./roulette";

// PRNG déterministe pour les tests (en prod c'est crypto). Reste dans ]0,1[.
function graine(s: number): Alea {
  let x = s >>> 0;
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return (x + 0.5) / 2 ** 32;
  };
}

const position = { lat: -24.7, lon: 14.1, altitude: 200 };
const proche: Destination = { cle: "puits", nom: "Le Puits", point: { lat: -24.69, lon: 14.11, altitude: 210 } };
const moyen: Destination = { cle: "oued", nom: "Oued sec", point: { lat: -24.63, lon: 14.18, altitude: 300 } };
const loin: Destination = { cle: "epave", nom: "Épave du Zeila", point: { lat: -24.2, lon: 14.6, altitude: 400 } };

const base: Contraintes = { eauRestanteL: 5, difficulte: "moderee", minutesAvantNuit: 300, risqueChaleur: "faible" };

describe("roulette de l'explorateur", () => {
  it("évalue un aller-retour réel : distance, durée et eau positives", () => {
    const e = evaluer(position, moyen, base);
    expect(e.distanceM).toBeGreaterThan(0);
    expect(e.dureeMin).toBeGreaterThan(0);
    expect(e.eauNecessaireL).toBeGreaterThan(0);
    // plus loin = plus long
    expect(evaluer(position, loin, base).dureeMin).toBeGreaterThan(e.dureeMin);
  });

  it("retire ce qui est dangereux ou hors de portée, garde le reste", () => {
    expect(raisonRejet({ distanceM: 0, dureeMin: 0, deniveleMonteeM: 0, eauNecessaireL: 0 }, base)).toBe("déjà sur place");
    const tropLoin: Evaluation = { distanceM: 40000, dureeMin: 600, deniveleMonteeM: 0, eauNecessaireL: 2 };
    expect(raisonRejet(tropLoin, base)).toMatch(/nuit/);
    const tropSoif: Evaluation = { distanceM: 8000, dureeMin: 120, deniveleMonteeM: 0, eauNecessaireL: 9 };
    expect(raisonRejet(tropSoif, base)).toMatch(/eau insuffisante/);
    const ok: Evaluation = { distanceM: 3000, dureeMin: 40, deniveleMonteeM: 0, eauNecessaireL: 1 };
    expect(raisonRejet(ok, base)).toBeNull();
  });

  it("prudente agrandit les cases proches, audacieuse les lointaines", () => {
    const court: Evaluation = { distanceM: 3000, dureeMin: 36, deniveleMonteeM: 0, eauNecessaireL: 0.6 };
    const longue: Evaluation = { distanceM: 22000, dureeMin: 270, deniveleMonteeM: 0, eauNecessaireL: 4.3 };
    expect(poidsProximite(court, base, "prudente")).toBeGreaterThan(poidsProximite(longue, base, "prudente"));
    expect(poidsProximite(longue, base, "audacieuse")).toBeGreaterThan(poidsProximite(court, base, "audacieuse"));
  });

  it("la sécurité gagne toujours : la roue ne contient que des destinations sûres", () => {
    const t = lancerRoulette(position, [proche, moyen, loin], base, [], { alea: graine(7) });
    expect(t.ouverte).toBe(true);
    if (!t.ouverte) return;
    const cles = t.cases.map((c) => c.cle);
    expect(cles).toContain("puits");
    expect(cles).not.toContain("epave"); // trop loin : retirée
    expect(t.rejetees.some((r) => r.cle === "epave")).toBe(true);
    const somme = t.cases.reduce((s, c) => s + c.probabilite, 0);
    expect(somme).toBeCloseTo(1, 6);
    expect(cles).toContain(t.gagnante.cle);
  });

  it("ferme la table quand le risque de chaleur est élevé", () => {
    const t = lancerRoulette(position, [proche, moyen], { ...base, risqueChaleur: "eleve" }, [], { alea: graine(1) });
    expect(t.ouverte).toBe(false);
    if (t.ouverte) return;
    expect(t.raison).toMatch(/chaleur/);
    expect(t.rejetees).toHaveLength(2);
  });

  it("ferme la table quand plus aucune destination n'est à portée", () => {
    const t = lancerRoulette(position, [proche, moyen, loin], { ...base, minutesAvantNuit: 5 }, [], { alea: graine(1) });
    expect(t.ouverte).toBe(false);
    if (t.ouverte) return;
    expect(t.raison).toMatch(/aucune destination/);
    expect(t.rejetees).toHaveLength(3);
  });

  it("est déterministe à graine fixée", () => {
    const a = lancerRoulette(position, [proche, moyen], base, [], { alea: graine(123) });
    const b = lancerRoulette(position, [proche, moyen], base, [], { alea: graine(123) });
    expect(a.ouverte && b.ouverte && a.gagnante.cle === b.gagnante.cle).toBe(true);
  });
});
