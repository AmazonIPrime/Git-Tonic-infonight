import { describe, expect, it } from "vitest";
import { GRAVITE } from "./qg";
import { DUREE_IMMOBILITE_MS, SEUIL_CHOC_G, detecterChute, normeG, type EchantillonG } from "./qg-chute";

/** Relevés toutes les 20 ms (50 Hz), à partir de `depuis`, d'une valeur donnée par `g(i)`. */
function serie(depuis: number, dureeMs: number, g: (i: number) => number): EchantillonG[] {
  return Array.from({ length: Math.round(dureeMs / 20) }, (_, i) => ({ t: depuis + i * 20, g: g(i) }));
}

/** Compose des tronçons à la suite. */
function suite(...troncons: [dureeMs: number, g: (i: number) => number][]): EchantillonG[] {
  let t = 0;
  return troncons.flatMap(([duree, g]) => {
    const morceau = serie(t, duree, g);
    t += duree;
    return morceau;
  });
}

const repos = () => 1;
const chuteLibre = () => 0.2;
const impact = () => 3.4;
const rebonds = (i: number) => (i % 2 === 0 ? 1.7 : 0.6);
const marche = (i: number) => (i % 2 === 0 ? 1.4 : 0.6);

describe("détection de chute", () => {
  it("lit la norme en g, et rien sans capteur", () => {
    expect(normeG({ x: 0, y: 0, z: GRAVITE })).toBeCloseTo(1);
    expect(normeG({ x: 0, y: null, z: GRAVITE })).toBeNull();
    expect(normeG(null)).toBeNull();
    expect(normeG(undefined)).toBeNull();
  });

  it("reconnaît une vraie chute : chute libre, choc, puis immobilité", () => {
    const releves = suite([500, repos], [300, chuteLibre], [40, impact], [300, rebonds], [DUREE_IMMOBILITE_MS + 200, repos]);
    const resultat = detecterChute(releves);
    expect(resultat.chute).toBe(true);
    expect(resultat.instantChocMs).toBe(800);
  });

  it("ne voit pas de chute dans un saut suivi de marche (pas d'immobilité)", () => {
    const releves = suite([500, repos], [300, chuteLibre], [40, impact], [3000, marche]);
    expect(detecterChute(releves)).toEqual({ chute: false, instantChocMs: null });
  });

  it("ne voit pas de chute dans un choc sans chute libre (téléphone tapé sur une table)", () => {
    const releves = suite([500, repos], [40, () => SEUIL_CHOC_G + 2], [3000, repos]);
    expect(detecterChute(releves).chute).toBe(false);
  });

  it("ne voit rien dans un téléphone posé", () => {
    expect(detecterChute(suite([6000, repos])).chute).toBe(false);
    expect(detecterChute([]).chute).toBe(false);
  });

  it("ignore une chute libre trop brève, ou un choc trop tardif", () => {
    const breve = suite([500, repos], [40, chuteLibre], [40, impact], [3000, repos]);
    expect(detecterChute(breve).chute).toBe(false);
    const tardif = suite([500, repos], [300, chuteLibre], [1200, repos], [40, impact], [3000, repos]);
    expect(detecterChute(tardif).chute).toBe(false);
  });

  it("exige que l'immobilité suive de près le choc, et dure assez", () => {
    const tardive = suite([500, repos], [300, chuteLibre], [40, impact], [1500, marche], [3000, repos]);
    expect(detecterChute(tardive).chute).toBe(false);
    const courte = suite([500, repos], [300, chuteLibre], [40, impact], [1000, repos], [400, marche]);
    expect(detecterChute(courte).chute).toBe(false);
  });
});
