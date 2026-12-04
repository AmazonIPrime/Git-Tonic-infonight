import { describe, expect, it } from "vitest";
import {
  detecterPics,
  mediane,
  mesurerPouls,
  moyenneCouleurs,
  moyenneGlissante,
  resumeMesure,
  type Echantillon,
} from "./sante-pouls";

/** Bruit déterministe (générateur congruentiel), uniforme entre -1 et 1 : les tests restent reproductibles. */
function generateurBruit(graine = 42) {
  let etat = graine;
  return () => {
    etat = (etat * 1_664_525 + 1_013_904_223) % 2 ** 32;
    return (etat / 2 ** 32) * 2 - 1;
  };
}

type Signal = { bpm?: number; amplitude?: number; bruit?: number; dureeMs?: number; fps?: number; rouge?: number; vert?: number };

/** Doigt sur la caméra : rouge élevé, battement sinusoïdal, dérive lente, bruit et images irrégulières. */
function serie({ bpm = 72, amplitude = 2, bruit = 0.3, dureeMs = 20_000, fps = 30, rouge = 200, vert = 40 }: Signal = {}): Echantillon[] {
  const aleatoire = generateurBruit();
  const echantillons: Echantillon[] = [];
  for (let t = 1000; t < 1000 + dureeMs; t += (1000 / fps) * (1 + 0.2 * aleatoire())) {
    const battement = amplitude * Math.sin((2 * Math.PI * bpm * t) / 60_000);
    const derive = 3 * Math.sin((2 * Math.PI * t) / 15_000);
    echantillons.push({ t, rouge: rouge + battement + derive + bruit * aleatoire(), vert, bleu: 20 });
  }
  return echantillons;
}

describe("pouls par la caméra : calcul", () => {
  it.each([60, 90, 150])("retrouve %i bpm malgré le bruit et la dérive", (bpm) => {
    const mesure = mesurerPouls(serie({ bpm }));
    expect(mesure).toMatchObject({ ok: true, qualite: "bonne" });
    expect(mesure.ok && Math.abs(mesure.bpm - bpm)).toBeLessThanOrEqual(2);
  });

  it("accepte une série dans le désordre et ignore les valeurs illisibles", () => {
    const melange = [...serie({ bpm: 90 })].reverse();
    melange.push({ t: Number.NaN, rouge: 0, vert: 0, bleu: 0 });
    expect(mesurerPouls(melange)).toMatchObject({ ok: true, bpm: 90 });
  });

  it("refuse un signal plat sans inventer de valeur", () => {
    expect(mesurerPouls(serie({ amplitude: 0, bruit: 0 }))).toEqual({ ok: false, raison: "faible", message: expect.stringMatching(/trop faible/) });
  });

  it("refuse du bruit pur", () => {
    expect(mesurerPouls(serie({ amplitude: 0, bruit: 3 }))).toMatchObject({ ok: false, raison: "bruit" });
  });

  it("refuse un battement noyé dans le bruit de l'image", () => {
    expect(mesurerPouls(serie({ amplitude: 1, bruit: 4 }))).toMatchObject({ ok: false, raison: "bruit" });
  });

  it("refuse une mesure trop courte ou vide", () => {
    expect(mesurerPouls([])).toMatchObject({ ok: false, raison: "duree" });
    expect(mesurerPouls(serie({ dureeMs: 6000 }))).toMatchObject({ ok: false, raison: "duree", message: expect.stringMatching(/trop courte/) });
  });

  it("refuse une caméra trop lente", () => {
    expect(mesurerPouls(serie({ fps: 5 }))).toMatchObject({ ok: false, raison: "cadence" });
  });

  it("détecte l'absence du doigt : image sombre ou pas assez rouge", () => {
    expect(mesurerPouls(serie({ rouge: 30 }))).toMatchObject({ ok: false, raison: "doigt" });
    expect(mesurerPouls(serie({ vert: 180 }))).toMatchObject({ ok: false, raison: "doigt", message: expect.stringMatching(/Doigt absent/) });
  });

  it("refuse un rythme hors de la plage 35 à 220 bpm", () => {
    expect(mesurerPouls(serie({ bpm: 30, dureeMs: 30_000 }))).toMatchObject({ ok: false, raison: "hors_bornes" });
  });

  it("résume la mesure pour l'explorateur", () => {
    expect(resumeMesure({ ok: true, bpm: 72, qualite: "bonne", regularite: 1, battements: 24 })).toBe("72 bpm, mesure de bonne qualité");
    expect(resumeMesure({ ok: true, bpm: 72, qualite: "correcte", regularite: 0.75, battements: 24 })).toBe("72 bpm, mesure de correcte qualité");
    expect(resumeMesure({ ok: false, raison: "doigt", message: "Doigt absent." })).toBe("Doigt absent.");
  });
});

describe("pouls par la caméra : outils", () => {
  it("fait la moyenne des couleurs des pixels RGBA", () => {
    expect(moyenneCouleurs(new Uint8ClampedArray([200, 40, 20, 255, 100, 20, 0, 255]))).toEqual({ rouge: 150, vert: 30, bleu: 10 });
    expect(moyenneCouleurs([])).toEqual({ rouge: 0, vert: 0, bleu: 0 });
  });

  it("calcule une moyenne glissante centrée et une médiane", () => {
    expect(moyenneGlissante([0, 3, 6, 9], 3)).toEqual([1.5, 3, 6, 7.5]);
    expect(mediane([5, 1, 3])).toBe(3);
    expect(mediane([4, 1, 3, 2])).toBe(2.5);
  });

  it("garde le plus haut de deux pics trop proches", () => {
    expect(detecterPics([0, 2, 0, 3, 0, 0, 0, 1, 0], 0.5, 4)).toEqual([3, 7]);
    expect(detecterPics([0, 3, 0, 2, 0, 0, 1, 0], 0.5, 4)).toEqual([1, 6]);
  });
});
