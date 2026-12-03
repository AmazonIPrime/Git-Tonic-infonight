import { describe, expect, it } from "vitest";
import type { Trajet } from "@/lib/data/trajet";
import { insecable } from "./textes";
import { INCONNU, statsGlobales, trierParDate, vueTrajet } from "./vue";

const MAINTENANT = new Date("2026-12-04T10:00:00Z");
// Environ 1,1 km plein nord, +50 m puis -20 m.
const montee: Trajet = {
  id: 7,
  nom: "Vers la dune 45",
  creeLe: "2026-12-03T08:00:00.000Z",
  points: [
    { lat: -24.73, lon: 15.47, altitude: 600 },
    { lat: -24.725, lon: 15.47, altitude: 650 },
    { lat: -24.72, lon: 15.47, altitude: 630 },
  ],
};
const sansAltitude: Trajet = {
  id: 9,
  nom: "Plaine",
  creeLe: "2026-12-04T07:00:00.000Z",
  points: [
    { lat: -24, lon: 15, altitude: null },
    { lat: -24.01, lon: 15, altitude: null },
  ],
};

describe("vue d'un trajet", () => {
  it("résume le trajet en textes prêts à afficher", () => {
    const v = vueTrajet(montee, MAINTENANT);
    expect(v).toMatchObject({ id: 7, nom: "Vers la dune 45", sousTitre: "hier · 3 points" });
    expect(v.stats.map((s) => s.libelle)).toEqual(["Distance", "Durée", "D+", "D−"]);
    expect(v.stats.map((s) => s.valeur.replaceAll(insecable(" "), " "))).toEqual(["1,1 km", "15 min", "+50 m", "−20 m"]);
    expect(v.resume).toMatch(/^Environ 15\smin de marche pour 1,1\skm, 50\sm de montée\.$/);
    expect(v.points).toEqual([
      { lat: -24.73, lon: 15.47 },
      { lat: -24.725, lon: 15.47 },
      { lat: -24.72, lon: 15.47 },
    ]);
  });

  it("n'invente pas de dénivelé sans altitude et tolère une date illisible", () => {
    const v = vueTrajet({ ...sansAltitude, creeLe: "illisible" }, MAINTENANT);
    expect(v.stats.slice(2).map((s) => s.valeur)).toEqual([INCONNU, INCONNU]);
    expect(v.sousTitre).toBe("date inconnue · 2 points");
    expect(v.resume).toMatch(/Altitudes indisponibles/);
  });
});

describe("liste et totaux", () => {
  it("trie du plus récent au plus ancien, puis par identifiant", () => {
    const meme = { ...montee, id: 8 };
    expect(trierParDate([montee, sansAltitude, meme]).map((t) => t.id)).toEqual([9, 8, 7]);
  });

  it("additionne distances et montées connues", () => {
    const s = statsGlobales([montee, sansAltitude], 3);
    expect(s).toMatchObject({ trajets: 2, monteeM: 50, lieux: 3 });
    expect(s.distanceM).toBeGreaterThan(2200);
    expect(s.distanceM).toBeLessThan(2300);
  });
});
