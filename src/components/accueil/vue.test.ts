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
  etapes: [],
};
const sansAltitude: Trajet = {
  id: 9,
  nom: "Plaine",
  creeLe: "2026-12-04T07:00:00.000Z",
  points: [
    { lat: -24, lon: 15, altitude: null },
    { lat: -24.01, lon: 15, altitude: null },
  ],
  etapes: [],
};

describe("vue d'un trajet", () => {
  it("résume le trajet en textes prêts à afficher", () => {
    const v = vueTrajet(montee, MAINTENANT);
    // Sans étape de passage, la ligne discrète ne dit que la date (les 3 points du tracé ne sont pas des étapes).
    expect(v).toMatchObject({ id: 7, nom: "Vers la dune 45", titre: "Vers la dune 45", detail: null, sousTitre: "hier", etapes: [] });
    expect(v.stats.map((s) => s.libelle)).toEqual(["Distance", "Durée", "D+", "D−"]);
    expect(v.stats.map((s) => s.valeur.replaceAll(insecable(" "), " "))).toEqual(["1,1 km", "15 min", "+50 m", "−20 m"]);
    expect(v.note).toBeNull();
    expect(v.points).toEqual([
      { lat: -24.73, lon: 15.47 },
      { lat: -24.725, lon: 15.47 },
      { lat: -24.72, lon: 15.47 },
    ]);
  });

  it("compte les étapes de passage choisies et garde leur position pour l'aperçu", () => {
    const etapes = [
      { id: "-24.725,15.47", lat: -24.725, lon: 15.47, nom: "Puits" },
      { id: "-24.722,15.47", lat: -24.722, lon: 15.47, nom: "Col" },
    ];
    const v = vueTrajet({ ...montee, etapes }, MAINTENANT);
    expect(v.sousTitre).toBe("hier · 2 étapes");
    expect(v.etapes).toEqual([
      { lat: -24.725, lon: 15.47 },
      { lat: -24.722, lon: 15.47 },
    ]);
    expect(vueTrajet({ ...montee, etapes: etapes.slice(0, 1) }, MAINTENANT).sousTitre).toBe("hier · 1 étape");
  });

  it("écrit « 0 m » sans signe pour un dénivelé nul", () => {
    const plat = vueTrajet({ ...montee, points: montee.points.map((p) => ({ ...p, altitude: 600 })) }, MAINTENANT);
    expect(plat.stats.slice(2).map((s) => s.valeur.replaceAll(insecable(" "), " "))).toEqual(["0 m", "0 m"]);
  });

  it("n'invente pas de dénivelé sans altitude et tolère une date illisible", () => {
    const v = vueTrajet({ ...sansAltitude, creeLe: "illisible" }, MAINTENANT);
    expect(v.stats.slice(2).map((s) => s.valeur)).toEqual([INCONNU, INCONNU]);
    expect(v.sousTitre).toBe("date inconnue");
    expect(v.note).toMatch(/Altitudes indisponibles/);
  });

  it("raccourcit un nom d'adresse brute en titre, le nom complet passant en sous-titre", () => {
    const v = vueTrajet({ ...montee, nom: "De 12 Sam Nujoma Avenue, Walvis Bay à Sossusvlei, Hardap" }, MAINTENANT);
    expect(v.titre).toBe("Sam Nujoma Avenue → Sossusvlei");
    expect(v.detail).toBe("De 12 Sam Nujoma Avenue, Walvis Bay à Sossusvlei, Hardap");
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
