import { describe, expect, it } from "vitest";
import { cartesATirer, choisirCarte, coter, DEFAUSSE_MINUTES, EMPRUNT_MAX } from "./cotes";
import { aleaReproductible, carte, observation } from "./outils-test";

const radio = carte("batterie:radio");
const gps = carte("batterie:gps");
const gourde = carte("presence:gourde");

describe("cote d'une carte", () => {
  it("part de l'a priori uniforme sans historique", () => {
    expect(coter(radio, [])).toMatchObject({ alpha: 1, beta: 1, moyenne: 0.5, propres: 0, empruntees: 0 });
  });

  it("se met à jour avec les réponses sur la carte", () => {
    const cote = coter(radio, [observation(radio, true), observation(radio, true), observation(radio, false)]);
    expect(cote).toMatchObject({ alpha: 3, beta: 2, moyenne: 0.6, propres: 3, empruntees: 0 });
    expect(cote.bas).toBeLessThan(0.6);
    expect(cote.haut).toBeGreaterThan(0.6);
  });

  it("emprunte au même genre, avec un poids plafonné", () => {
    const historique = Array.from({ length: 10 }, (_, i) => observation(gps, i < 5));
    expect(coter(radio, historique)).toMatchObject({ alpha: 3, beta: 3, propres: 0, empruntees: EMPRUNT_MAX });
    expect(coter(gourde, historique)).toMatchObject({ alpha: 1, beta: 1, empruntees: 0 });
  });
});

describe("tirage", () => {
  it("met en défausse une carte vérifiée récemment, puis la remet en jeu", () => {
    const historique = [observation(radio, false, "2026-12-03T20:00:00Z")];
    const juste = Date.parse("2026-12-03T20:05:00Z");
    expect(cartesATirer([radio, gps], historique, juste)).toEqual([gps]);
    expect(cartesATirer([radio, gps], historique, juste + DEFAUSSE_MINUTES * 60_000)).toEqual([radio, gps]);
    expect(cartesATirer([radio], [observation(radio, false)])).toEqual([]);
  });

  it("ne tire rien d'un paquet vide", () => {
    expect(choisirCarte([], [])).toBeNull();
  });

  it("fait passer d'abord les cartes signalées par le calcul", () => {
    const signalee = carte("alerte:eau insuffisante", ["Eau insuffisante."]);
    const historique = Array.from({ length: 30 }, () => observation(radio, true));
    expect(choisirCarte([radio, signalee], historique, aleaReproductible(1))).toBe(signalee);
  });

  it("apprend à tirer plus souvent le contrôle qui révèle des problèmes, sans abandonner les autres", () => {
    const historique = [
      ...Array.from({ length: 8 }, (_, i) => observation(radio, i < 6)),
      ...Array.from({ length: 8 }, (_, i) => observation(gourde, i < 2)),
    ];
    const alea = aleaReproductible(42);
    let radios = 0;
    for (let i = 0; i < 500; i++) if (choisirCarte([gourde, radio], historique, alea) === radio) radios++;
    expect(radios).toBeGreaterThan(425);
    expect(radios).toBeLessThan(500);
  });
});
