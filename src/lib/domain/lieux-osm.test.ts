import { describe, expect, it } from "vitest";
import {
  boiteTuile,
  bornerMarge,
  cleTuile,
  dedoublonner,
  LIBELLES_LIEU_OSM,
  lieuxDansCouloir,
  lireElementOverpass,
  lireLieuxJson,
  lireReponseOverpass,
  MARGE_MAX_M,
  MARGE_MIN_M,
  rangerParTuile,
  requeteOverpass,
  routeValide,
  tuileDe,
  tuilesCouloir,
  typeDepuisTags,
  type LieuOsm,
} from "./lieux-osm";

const noeud = (id: number, tags: Record<string, string>, lat = -24.4871301, lon = 15.7984921) => ({ type: "node", id, lat, lon, tags });

const lieu = (id: string, lat: number, lon: number, extra: Partial<LieuOsm> = {}): LieuOsm => ({
  id,
  nom: id,
  type: "camping",
  lat,
  lon,
  source: "OpenStreetMap",
  eauPotable: false,
  nonVerifie: false,
  ...extra,
});

describe("typeDepuisTags", () => {
  it("reconnaît chaque filtre retenu", () => {
    expect(typeDepuisTags({ tourism: "camp_site" })).toBe("camping");
    expect(typeDepuisTags({ tourism: "wilderness_hut" })).toBe("refuge");
    expect(typeDepuisTags({ tourism: "alpine_hut" })).toBe("refuge");
    expect(typeDepuisTags({ amenity: "shelter" })).toBe("abri");
    expect(typeDepuisTags({ amenity: "drinking_water" })).toBe("eau-potable");
    expect(typeDepuisTags({ amenity: "water_point" })).toBe("point-eau");
    expect(typeDepuisTags({ amenity: "fuel" })).toBe("carburant");
    expect(typeDepuisTags({ natural: "spring" })).toBe("source");
    expect(typeDepuisTags({ man_made: "water_well" })).toBe("puits");
    expect(typeDepuisTags({ place: "town" })).toBe("ville");
    expect(typeDepuisTags({ place: "village" })).toBe("village");
    expect(typeDepuisTags({ place: "hamlet" })).toBe("hameau");
  });

  it("suit la priorité quand plusieurs filtres correspondent, ignore les autres types", () => {
    expect(typeDepuisTags({ tourism: "camp_site", amenity: "drinking_water" })).toBe("camping");
    expect(typeDepuisTags({ amenity: "fuel", place: "village" })).toBe("carburant");
    expect(typeDepuisTags({ tourism: "hotel" })).toBeNull();
    expect(typeDepuisTags({ amenity: 3 })).toBeNull();
  });
});

describe("lireElementOverpass", () => {
  it("lit un nœud nommé, avec la source et l'identifiant OSM", () => {
    expect(lireElementOverpass(noeud(4289452797, { name: "Sesriem", place: "hamlet" }))).toEqual({
      id: "node/4289452797",
      nom: "Sesriem",
      type: "hameau",
      lat: -24.4871301,
      lon: 15.7984921,
      source: "OpenStreetMap",
      eauPotable: false,
      nonVerifie: false,
    });
  });

  it("préfère name:fr, et prend le libellé français du type faute de nom", () => {
    expect(lireElementOverpass(noeud(1, { name: "Windhoek", "name:fr": "Windhoek (FR)", place: "town" }))?.nom).toBe("Windhoek (FR)");
    expect(lireElementOverpass(noeud(2, { man_made: "water_well", name: "  " }))?.nom).toBe(LIBELLES_LIEU_OSM.puits);
    expect(lireElementOverpass(noeud(3, { amenity: "fuel" }))?.nom).toBe("Station-service");
  });

  it("place un chemin ou une relation à son centre", () => {
    const chemin = { type: "way", id: 237457622, center: { lat: -24.4849326, lon: 15.7973915 }, tags: { tourism: "camp_site", name: "Sesriem Campsite", drinking_water: "yes" } };
    expect(lireElementOverpass(chemin)).toMatchObject({ id: "way/237457622", lat: -24.4849326, lon: 15.7973915, type: "camping", eauPotable: true, nonVerifie: false });
    expect(lireElementOverpass({ ...chemin, type: "relation" })?.id).toBe("relation/237457622");
  });

  it("marque la potabilité : à vérifier pour puits, sources et points d'eau, sauf drinking_water=yes", () => {
    const eau = (tags: Record<string, string>) => {
      const l = lireElementOverpass(noeud(9, tags));
      return l && { eauPotable: l.eauPotable, nonVerifie: l.nonVerifie };
    };
    expect(eau({ man_made: "water_well" })).toEqual({ eauPotable: false, nonVerifie: true });
    expect(eau({ natural: "spring" })).toEqual({ eauPotable: false, nonVerifie: true });
    expect(eau({ amenity: "water_point" })).toEqual({ eauPotable: false, nonVerifie: true });
    expect(eau({ man_made: "water_well", drinking_water: "yes" })).toEqual({ eauPotable: true, nonVerifie: false });
    expect(eau({ amenity: "drinking_water" })).toEqual({ eauPotable: true, nonVerifie: false });
    expect(eau({ amenity: "drinking_water", drinking_water: "no" })).toEqual({ eauPotable: false, nonVerifie: true });
    expect(eau({ natural: "spring", drinking_water: "no" })).toEqual({ eauPotable: false, nonVerifie: true });
    // Un lieu qui n'est pas un point d'eau n'est jamais « non vérifié ».
    expect(eau({ tourism: "camp_site", drinking_water: "no" })).toEqual({ eauPotable: false, nonVerifie: false });
    expect(eau({ place: "village" })).toEqual({ eauPotable: false, nonVerifie: false });
  });

  it("ignore les éléments illisibles", () => {
    for (const e of [
      null,
      "nœud",
      [],
      { type: "node", id: 1, lat: -24, lon: 15 },
      { type: "area", id: 1, lat: -24, lon: 15, tags: { place: "village" } },
      noeud(-1, { place: "village" }),
      { ...noeud(1, { place: "village" }), id: "1" },
      { ...noeud(1, { place: "village" }), id: 1.5 },
      noeud(1, { place: "village" }, 95, 15),
      { type: "way", id: 1, tags: { place: "village" } },
      noeud(1, { tourism: "hotel" }),
    ]) {
      expect(lireElementOverpass(e)).toBeNull();
    }
  });
});

describe("lireReponseOverpass", () => {
  it("lit les éléments valides, sans doublon", () => {
    const json = { elements: [noeud(1, { place: "village" }), noeud(1, { place: "village" }), "x", noeud(2, { tourism: "hotel" }), noeud(3, { natural: "spring" })] };
    expect(lireReponseOverpass(json)?.map((l) => l.id)).toEqual(["node/1", "node/3"]);
  });

  it("garde une réponse vide (aucun lieu dans la zone)", () => {
    expect(lireReponseOverpass({ version: 0.6, elements: [] })).toEqual([]);
  });

  it("refuse une réponse sans éléments ou marquée en erreur (résultat partiel)", () => {
    expect(lireReponseOverpass(null)).toBeNull();
    expect(lireReponseOverpass({ elements: "aucun" })).toBeNull();
    expect(lireReponseOverpass({ elements: [noeud(1, { place: "village" })], remark: "runtime error: Query timed out in \"query\" at line 1 after 25 seconds." })).toBeNull();
    expect(lireReponseOverpass({ elements: [], remark: "runtime remark: rien" })).toEqual([]);
  });
});

describe("lireLieuxJson", () => {
  it("relit les lieux enregistrés et écarte les entrées invalides", () => {
    const bon = lieu("node/1", -24.5, 15.8);
    const texte = JSON.stringify([bon, { ...bon, type: "hotel" }, { ...bon, id: 3 }, { ...bon, lat: 200 }, { ...bon, eauPotable: "oui" }, null]);
    expect(lireLieuxJson(texte)).toEqual([bon]);
  });

  it("rend une liste vide pour un texte illisible", () => {
    expect(lireLieuxJson("{pas du json")).toEqual([]);
    expect(lireLieuxJson('{"a":1}')).toEqual([]);
    expect(lireLieuxJson(null)).toEqual([]);
  });
});

describe("dedoublonner", () => {
  it("garde le premier lieu de chaque objet OSM", () => {
    const a = lieu("way/1", -24, 15);
    expect(dedoublonner([a, { ...a, nom: "copie" }, lieu("node/1", -24, 15)])).toEqual([a, lieu("node/1", -24, 15)]);
  });
});

describe("tuiles", () => {
  it("découpe la grille en tuiles fixes de 0,25°", () => {
    expect(tuileDe({ lat: -24.4871301, lon: 15.7984921 })).toEqual({ lat: -98, lon: 63 });
    expect(cleTuile({ lat: -98, lon: 63 })).toBe("-98:63");
    expect(boiteTuile({ lat: -98, lon: 63 })).toEqual({ sud: -24.5, ouest: 15.75, nord: -24.25, est: 16 });
    expect(tuileDe({ lat: -24.5, lon: 16 })).toEqual({ lat: -98, lon: 64 });
  });

  it("borne la marge", () => {
    expect(bornerMarge(3000)).toBe(3000);
    expect(bornerMarge(0)).toBe(MARGE_MIN_M);
    expect(bornerMarge(1e9)).toBe(MARGE_MAX_M);
    expect(bornerMarge(Number.NaN)).toBe(MARGE_MIN_M);
  });

  it("ne garde que les points valides et double un point seul", () => {
    expect(routeValide([])).toEqual([]);
    expect(routeValide([{ lat: -24, lon: 15 }, { lat: 200, lon: 0 }, null])).toEqual([{ lat: -24, lon: 15 }, { lat: -24, lon: 15 }]);
  });

  it("couvre un point seul par sa tuile, et ses voisines quand il est près d'un bord", () => {
    expect(tuilesCouloir([], 3000)).toEqual([]);
    expect(tuilesCouloir([{ lat: -24.6, lon: 15.6 }], 3000)).toEqual([{ lat: -99, lon: 62 }]);
    const coin = tuilesCouloir([{ lat: -24.501, lon: 15.749 }], 3000).map(cleTuile).sort((a, b) => a.localeCompare(b));
    expect(coin).toEqual(["-98:62", "-98:63", "-99:62", "-99:63"]);
  });

  it("suit une diagonale dans l'ordre du trajet, sans sauter de tuile ni en répéter", () => {
    const tuiles = tuilesCouloir([{ lat: -24.9, lon: 15.0 }, { lat: -24.3, lon: 16.0 }], 3000);
    const cles = tuiles.map(cleTuile);
    expect(new Set(cles).size).toBe(cles.length);
    expect(cles.slice(0, 4)).toContain(cleTuile(tuileDe({ lat: -24.9, lon: 15.0 })));
    expect(cles).toContain(cleTuile(tuileDe({ lat: -24.3, lon: 16.0 })));
    // Chaque point de la ligne (pas de 100 m) tombe dans une tuile retenue.
    for (let i = 0; i <= 100; i++) {
      const p = { lat: -24.9 + (0.6 * i) / 100, lon: 15.0 + i / 100 };
      expect(cles).toContain(cleTuile(tuileDe(p)));
    }
    expect(tuiles.length).toBeLessThan(20);
  });
});

describe("requeteOverpass", () => {
  it("demande tous les filtres retenus dans chaque boîte, centre des surfaces compris", () => {
    const q = requeteOverpass([{ sud: -24.5, ouest: 15.75, nord: -24.25, est: 16 }]);
    expect(q).toBe(
      "[out:json][timeout:25];(" +
        'nwr["tourism"~"^(camp_site|wilderness_hut|alpine_hut)$"](-24.5,15.75,-24.25,16);' +
        'nwr["amenity"~"^(drinking_water|shelter|water_point|fuel)$"](-24.5,15.75,-24.25,16);' +
        'nwr["natural"="spring"](-24.5,15.75,-24.25,16);' +
        'nwr["man_made"="water_well"](-24.5,15.75,-24.25,16);' +
        'nwr["place"~"^(town|village|hamlet)$"](-24.5,15.75,-24.25,16);' +
        ");out center tags;",
    );
    expect(requeteOverpass([boiteTuile({ lat: 0, lon: 0 }), boiteTuile({ lat: 1, lon: 1 })]).match(/nwr/g)).toHaveLength(10);
  });
});

describe("rangerParTuile", () => {
  it("range les lieux dans la tuile qui les contient et garde les tuiles vides", () => {
    const dedans = lieu("node/1", -24.4, 15.8);
    const ailleurs = lieu("node/2", -20, 15.8);
    const r = rangerParTuile([dedans, ailleurs], [{ lat: -98, lon: 63 }, { lat: -99, lon: 63 }]);
    expect(Object.fromEntries(r)).toEqual({ "-98:63": [dedans], "-99:63": [] });
  });
});

describe("lieuxDansCouloir", () => {
  const route = [{ lat: -24.5, lon: 15.5 }, { lat: -24.5, lon: 16.0 }];

  it("garde les lieux à moins de la marge, classés le long de la route", () => {
    const loin = lieu("node/1", -24.6, 15.6); // ~11 km au sud
    const fin = lieu("node/2", -24.51, 15.9); // ~1,1 km, vers la fin
    const debut = lieu("node/3", -24.49, 15.6); // ~1,1 km, vers le début
    const r = lieuxDansCouloir(route, [loin, fin, debut, debut], 3000);
    expect(r.map((l) => l.id)).toEqual(["node/3", "node/2"]);
    expect(r[0].ecartRouteM).toBeGreaterThan(1000);
    expect(r[0].ecartRouteM).toBeLessThan(1200);
    expect(r[0].distanceDepuisDepartM).toBeLessThan(r[1].distanceDepuisDepartM);
    expect(lieuxDansCouloir(route, [loin], 15_000).map((l) => l.id)).toEqual(["node/1"]);
  });

  it("à distance égale du départ, met le plus proche de la route d'abord ; route vide = aucun lieu", () => {
    const pres = lieu("node/1", -24.495, 15.7);
    const moinsPres = lieu("node/2", -24.48, 15.7);
    expect(lieuxDansCouloir(route, [moinsPres, pres], 3000).map((l) => l.id)).toEqual(["node/1", "node/2"]);
    expect(lieuxDansCouloir([], [pres], 3000)).toEqual([]);
  });
});
