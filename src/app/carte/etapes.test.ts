import { describe, expect, it } from "vitest";
import { creerEtape, type Etape as EtapePassage } from "@/lib/domain/etapes";
import {
  ajouterChoix,
  lireReponseItineraire,
  lireResultatsRecherche,
  MA_POSITION,
  MODES,
  nomPropose,
  pointDe,
  resumeCourt,
  urlItineraire,
  urlRecherche,
  versEtapePassage,
  type Affichage,
} from "./etapes";

function etape(lat: number, lon: number, nom: string): EtapePassage {
  const r = creerEtape({ lat, lon, nom });
  if (!r.ok) throw new Error("étape de test invalide");
  return r.etape;
}

const a = { lat: -24.7, lon: 15.3 };
const b = { lat: -24.8, lon: 15.4 };
const resume = { distanceM: 12_400, deniveleMonteeM: 120.4, deniveleDescenteM: 80.6, dureeH: 3.17, altitudesIncompletes: false };

describe("étapes", () => {
  it("prend la position GPS pour « Ma position », le point choisi sinon", () => {
    expect(pointDe(MA_POSITION, a)).toBe(a);
    expect(pointDe(MA_POSITION, null)).toBeNull();
    expect(pointDe({ nom: "Camp", point: b, genre: "lieu" }, a)).toBe(b);
  });

  it("construit les adresses du serveur de l'appli (URL relatives), position arrondie au kilomètre", () => {
    expect(urlItineraire(a, b)).toBe("/api/geo/itineraire?de=-24.7%2C15.3&a=-24.8%2C15.4");
    expect(urlRecherche("Sossus", null)).toBe("/api/geo/recherche?q=Sossus");
    // Les étapes ne sont passées que s'il y en a, au format de serialiserEtapes.
    expect(urlItineraire(a, b, [])).toBe(urlItineraire(a, b));
    const url = new URL(urlItineraire(a, b, [etape(-24.75, 15.35, "Puits"), etape(-24.78, 15.38, "Col")]), "https://x");
    expect(url.searchParams.get("etapes")).toBe("-24.750000,15.350000,Puits|-24.780000,15.380000,Col");
    expect(urlRecherche("Sossus", { lat: -24.71234, lon: 15.30987 })).toBe("/api/geo/recherche?q=Sossus&lat=-24.71&lon=15.31");
  });

  it("propose un nom borné à 80 caractères", () => {
    const le = new Date("2026-12-04T10:00:00Z");
    expect(nomPropose(MA_POSITION, { nom: "Sossusvlei", point: b, genre: "adresse", detail: "Hardap, Namibie" }, le)).toBe("Vers Sossusvlei");
    const rue = { nom: "12 Sam Nujoma Avenue", point: a, genre: "adresse" as const, detail: "9000 Walvis Bay, Erongo, Namibie" };
    expect(nomPropose(rue, { nom: "Sossusvlei", point: b, genre: "adresse" }, le)).toBe("Walvis Bay → Sossusvlei");
    expect(nomPropose(MA_POSITION, { nom: "x".repeat(200), point: b, genre: "adresse" }, le)).toHaveLength(80);
  });

  it("résume l'itinéraire en une ligne", () => {
    const affichage: Affichage = { titre: "Vers B", mode: "vol-oiseau", source: "s", points: [a, b], resume, nomPropose: null, etapes: [], troncons: [], manoeuvres: [], nomArrivee: "B" };
    expect(resumeCourt(affichage)).toBe("12,4 km · 3 h 10 de marche · à vol d'oiseau, hors piste");
  });
});

describe("lireReponseItineraire", () => {
  const bonne = { itineraire: { mode: "pied", points: [a, b], source: "OSRM" }, resume };

  it("lit une réponse complète, sans détail s'il manque", () => {
    expect(lireReponseItineraire(bonne)).toEqual({ itineraire: { mode: "pied", points: [a, b], source: "OSRM" }, resume, troncons: [], manoeuvres: [] });
  });

  it("lit le détail par tronçon et les manœuvres, sans jamais un détail à trous", () => {
    const troncon = { mode: "pied", distanceM: 4200, dureeH: 1.08, deniveleMonteeM: 40, deniveleDescenteM: 10, altitudesIncompletes: false };
    const virage = { point: a, type: "turn", modificateur: "left", nom: "Piste C14" };
    const lu = lireReponseItineraire({ ...bonne, troncons: [troncon, { ...troncon, mode: "vol-oiseau" }], manoeuvres: [virage, { point: b, type: "arrive", nom: "" }, { type: "turn" }, null] });
    expect(lu?.troncons).toEqual([troncon, { ...troncon, mode: "vol-oiseau" }]);
    expect(lu?.manoeuvres).toEqual([virage, { point: b, type: "arrive", modificateur: null, nom: "" }]);
    expect(lireReponseItineraire({ ...bonne, troncons: [troncon, { ...troncon, distanceM: "4" }] })?.troncons).toEqual([]);
    expect(lireReponseItineraire({ ...bonne, troncons: [{ ...troncon, mode: "voiture" }] })?.troncons).toEqual([]);
  });

  it("accepte un trajet mixte (en partie à pied, en partie hors piste) et l'écrit en clair", () => {
    const mixte = { ...bonne, itineraire: { ...bonne.itineraire, mode: "mixte" } };
    expect(lireReponseItineraire(mixte)?.itineraire.mode).toBe("mixte");
    expect(MODES.mixte).toBe("En partie à pied, en partie hors piste");
  });

  it.each([
    ["rien", null],
    ["sans résumé", { itineraire: bonne.itineraire }],
    ["mode inconnu", { ...bonne, itineraire: { ...bonne.itineraire, mode: "voiture" } }],
    ["un seul point", { ...bonne, itineraire: { ...bonne.itineraire, points: [a] } }],
    ["point faux", { ...bonne, itineraire: { ...bonne.itineraire, points: [a, { lat: 200, lon: 0 }] } }],
    ["source absente", { ...bonne, itineraire: { mode: "pied", points: [a, b] } }],
    ["distance absente", { ...bonne, resume: { ...resume, distanceM: "12" } }],
  ])("refuse une réponse %s", (_, json) => {
    expect(lireReponseItineraire(json)).toBeNull();
  });
});

describe("ajout d'une étape choisie", () => {
  it("borne le nom à ce qu'accepte une étape", () => {
    expect(versEtapePassage({ nom: `  ${"x".repeat(80)} `, point: a, genre: "adresse" }, a)).toEqual({ ...a, nom: "x".repeat(60) });
  });

  it("place le choix au plus petit détour, ou dit pourquoi il refuse", () => {
    const camp = { nom: "Camp", point: { lat: -24.75, lon: 15.35 }, genre: "lieu" as const };
    const r = ajouterChoix([], camp, null, a, b);
    expect(r).toMatchObject({ ok: true, etapes: [{ nom: "Camp", lat: -24.75, lon: 15.35 }] });
    expect(ajouterChoix(r.ok ? r.etapes : [], camp, null, a, b)).toMatchObject({ ok: false, raison: "doublon" });
    expect(ajouterChoix([], MA_POSITION, null, a, b)).toMatchObject({ ok: false, raison: "point", message: expect.stringMatching(/GPS inconnue/) });
  });
});

describe("lireResultatsRecherche", () => {
  it("garde les résultats bien formés", () => {
    const bon = { nom: "Sossusvlei", detail: "Hardap, Namibie", lat: -24.73, lon: 15.29 };
    expect(lireResultatsRecherche({ resultats: [bon, { nom: "x" }, null] })).toEqual([bon]);
    expect(lireResultatsRecherche({})).toEqual([]);
    expect(lireResultatsRecherche(null)).toEqual([]);
  });
});
