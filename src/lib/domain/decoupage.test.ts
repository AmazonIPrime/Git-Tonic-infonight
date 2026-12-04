import { describe, expect, it } from "vitest";
import {
  choisirLieuEtape,
  decouperTrajet,
  distanceLisible,
  estTypeLieu,
  etapesDepuisDecoupage,
  journeesAuxEtapes,
  limitesJournee,
  nomEtapeLieu,
  type CandidatLieu,
  type Coupe,
  type Decoupage,
} from "./decoupage";
import { MAX_ETAPES, MAX_LONGUEUR_NOM_ETAPE } from "./etapes";
import { distanceMetres, resumerTrajet, type PointGps, type PointTrajet } from "./trajet";

// Données factices de test : des lignes ouest → est dans le Namib, à la latitude -24.
const LAT = -24;
const LON0 = 15;
const M_PAR_DEGRE_LON = distanceMetres({ lat: LAT, lon: 15 }, { lat: LAT, lon: 16 });
const M_PAR_DEGRE_LAT = distanceMetres({ lat: 0, lon: 0 }, { lat: 1, lon: 0 });

/** Point à km du départ sur la ligne, décalé de nordM vers le nord. */
const point = (km: number, nordM = 0): PointGps => ({ lat: LAT + nordM / M_PAR_DEGRE_LAT, lon: LON0 + (km * 1000) / M_PAR_DEGRE_LON });

/** Ligne de totalKm, un point par pasKm ; pente en m de dénivelé par km (null : altitudes inconnues). */
function ligne(totalKm: number, pasKm = 1, penteMParKm: number | null = 0): PointTrajet[] {
  const n = Math.round(totalKm / pasKm);
  return Array.from({ length: n + 1 }, (_, i) => ({
    ...point(i * pasKm),
    altitude: penteMParKm === null ? null : 500 + penteMParKm * i * pasKm,
  }));
}

const total = (points: readonly PointTrajet[]) => resumerTrajet(points, new Date(0));
const somme = (valeurs: number[]) => valeurs.reduce((s, v) => s + v, 0);

describe("limitesJournee", () => {
  it.each([
    [{}, { heures: 6, km: null }],
    [{ maxHeuresParJour: 1 }, { heures: 2, km: null }],
    [{ maxHeuresParJour: 12 }, { heures: 10, km: null }],
    [{ maxHeuresParJour: Number.NaN }, { heures: 6, km: null }],
    [{ pauseChaleur: true }, { heures: 4, km: null }],
    [{ maxHeuresParJour: 3, pauseChaleur: true }, { heures: 2, km: null }],
    [{ maxKmParJour: 20 }, { heures: 6, km: 20 }],
    [{ maxKmParJour: 2 }, { heures: 6, km: 5 }],
    [{ maxKmParJour: 300 }, { heures: 6, km: 80 }],
    [{ maxKmParJour: -4 }, { heures: 6, km: null }],
    [{ maxKmParJour: Number.POSITIVE_INFINITY }, { heures: 6, km: null }],
  ])("%o → %o", (options, attendu) => {
    expect(limitesJournee(options)).toEqual(attendu);
  });
});

describe("decouperTrajet", () => {
  it("rien à découper sous deux points", () => {
    expect(decouperTrajet([])).toMatchObject({ journees: [], coupes: [] });
    expect(decouperTrajet([{ ...point(0), altitude: null }])).toMatchObject({ journees: [], coupes: [], altitudesIncompletes: true });
  });

  it("trajet plat : journées de 6 h, coupes au bout de chacune", () => {
    const points = ligne(100);
    const { journees, coupes, altitudesIncompletes } = decouperTrajet(points);
    expect(altitudesIncompletes).toBe(false);
    expect(journees.map((j) => j.index)).toEqual([1, 2, 3, 4]);
    for (const j of journees.slice(0, 3)) expect(j.dureeH).toBeCloseTo(6, 6);
    expect(somme(journees.map((j) => j.distanceM))).toBeCloseTo(total(points).distanceM, 3);
    expect(somme(journees.map((j) => j.dureeH))).toBeCloseTo(total(points).dureeH, 6);
    expect(coupes.map((c) => c.jour)).toEqual([1, 2, 3]);
    coupes.forEach((c, k) => {
      expect(c.distanceDepuisDepartM).toBeCloseTo(journees[k].finM, 6);
      expect(journees[k + 1].debutM).toBeCloseTo(c.distanceDepuisDepartM, 6);
      // Le point de coupe est sur le tronçon qui commence à indexPoint.
      const debut = distanceMetres(points[0], points[c.indexPoint]);
      expect(distanceMetres(points[0], c.point)).toBeGreaterThanOrEqual(debut - 1);
      expect(distanceMetres(points[0], c.point)).toBeLessThanOrEqual(debut + distanceMetres(points[c.indexPoint], points[c.indexPoint + 1]) + 1);
      expect(distanceMetres(points[0], c.point)).toBeCloseTo(c.distanceDepuisDepartM, -1);
    });
  });

  it("montée : journées plus courtes, dénivelé réparti au prorata", () => {
    const plat = decouperTrajet(ligne(60)).journees[0];
    const { journees } = decouperTrajet(ligne(60, 1, 100));
    expect(journees[0].distanceM).toBeLessThan(plat.distanceM);
    expect(journees[0].deniveleMonteeM).toBeCloseTo(journees[0].distanceM / 10, -1);
    expect(journees[0].deniveleDescenteM).toBe(0);
    expect(somme(journees.map((j) => j.deniveleMonteeM))).toBeCloseTo(6000, 3);
  });

  it("descente : dénivelé négatif compté en descente", () => {
    const { journees } = decouperTrajet(ligne(40, 1, -50));
    expect(journees[0].deniveleMonteeM).toBe(0);
    expect(somme(journees.map((j) => j.deniveleDescenteM))).toBeCloseTo(2000, 3);
  });

  it("altitudes inconnues : pente supposée nulle et signalée", () => {
    const d = decouperTrajet(ligne(40, 1, null));
    expect(d.altitudesIncompletes).toBe(true);
    expect(d.journees[0].dureeH).toBeCloseTo(6, 6);
  });

  it("une seule journée : aucune coupe", () => {
    const { journees, coupes } = decouperTrajet(ligne(20));
    expect(journees).toHaveLength(1);
    expect(coupes).toEqual([]);
    expect(journees[0]).toMatchObject({ index: 1, debutM: 0 });
  });

  it("dernière journée trop courte : rattachée à la précédente", () => {
    const points = ligne(36); // un peu plus de 7 h de marche à plat
    const { journees, coupes } = decouperTrajet(points);
    expect(coupes).toEqual([]);
    expect(journees).toHaveLength(1);
    expect(journees[0].dureeH).toBeCloseTo(total(points).dureeH, 6);
    expect(journees[0].finM).toBeCloseTo(total(points).distanceM, 3);
  });

  it("dernière journée assez longue (au moins 25 %) : gardée", () => {
    const { journees, coupes } = decouperTrajet(ligne(40));
    expect(journees).toHaveLength(2);
    expect(coupes).toHaveLength(1);
  });

  it("total pile égal à deux journées : pas de journée vide", () => {
    const points = ligne(40);
    const { journees, coupes } = decouperTrajet(points, { maxHeuresParJour: total(points).dureeH / 2 });
    expect(journees).toHaveLength(2);
    expect(coupes).toHaveLength(1);
  });

  it("un tronçon plus long que plusieurs journées est coupé plusieurs fois", () => {
    const points = [{ ...point(0), altitude: 0 }, { ...point(100), altitude: 0 }];
    const { coupes } = decouperTrajet(points);
    expect(coupes).toHaveLength(3);
    for (const c of coupes) {
      expect(c.indexPoint).toBe(0);
      expect(c.point.lat).toBeCloseTo(LAT, 9);
      expect(distanceMetres(points[0], c.point)).toBeCloseTo(c.distanceDepuisDepartM, -1);
    }
  });

  it("plafond en kilomètres : il coupe avant les heures", () => {
    const { journees } = decouperTrajet(ligne(90), { maxKmParJour: 20 });
    expect(journees).toHaveLength(5);
    for (const j of journees.slice(0, 4)) expect(j.distanceM).toBeCloseTo(20_000, 6);
  });

  it("dernière journée jugée sur la limite la plus contraignante (ici les km)", () => {
    // 46 km par jours de 20 km : reste 6 km = 30 % d'une journée en km, mais 20 % en heures.
    const { journees } = decouperTrajet(ligne(46), { maxKmParJour: 20 });
    expect(journees).toHaveLength(3);
  });

  it("fenêtres : ± 15 % de la journée, dans la route", () => {
    const points = ligne(100);
    const { journees, coupes } = decouperTrajet(points);
    coupes.forEach((c, k) => {
      const demi = journees[k].distanceM * 0.15;
      expect(c.fenetreM[0]).toBeCloseTo(c.distanceDepuisDepartM - demi, 6);
      expect(c.fenetreM[1]).toBeCloseTo(c.distanceDepuisDepartM + demi, 6);
    });
    expect(coupes.at(-1)?.fenetreM[1]).toBeLessThanOrEqual(total(points).distanceM);
  });

  it("un saut d'altitude aberrant ne bloque pas le découpage (durée plafonnée, pas infinie)", () => {
    // Pente de 10 000 m par km : Tobler donne une vitesse nulle, donc une durée infinie sans plafond.
    const points = [0, 1, 2].map((i) => ({ ...point(i), altitude: i * 1e7 }));
    const { journees } = decouperTrajet(points);
    expect(journees.length).toBeGreaterThan(0);
    expect(journees.every((j) => Number.isFinite(j.dureeH) && j.dureeH <= 6 + 1e-6 || j.index === journees.length)).toBe(true);
    expect(somme(journees.map((j) => j.distanceM))).toBeCloseTo(distanceMetres(points[0], points[2]), 3);
  }, 5000);

  it("pause chaleur : journées plus courtes", () => {
    expect(decouperTrajet(ligne(100), { pauseChaleur: true }).journees[0].dureeH).toBeCloseTo(4, 6);
  });
});

/* ---------- Choix d'un lieu ---------- */

const ROUTE = ligne(100);
const DECOUPAGE = decouperTrajet(ROUTE);
const COUPE = DECOUPAGE.coupes[0];
const KM_COUPE = COUPE.distanceDepuisDepartM / 1000;

/** Candidat factice à km de la route (le long), nordM à côté. */
const lieu = (id: string, type: string, km: number, nordM: number, autre: Partial<CandidatLieu> = {}): CandidatLieu => ({
  id,
  nom: `Lieu ${id}`,
  type,
  ...point(km, nordM),
  source: "test",
  ...autre,
});

const choisir = (candidats: CandidatLieu[], coupe: Coupe = COUPE, route: PointGps[] = ROUTE) => choisirLieuEtape(coupe, candidats, route);

describe("choisirLieuEtape", () => {
  it.each([
    ["camping", "eau-potable"],
    ["refuge", "source"],
    ["abri", "village"],
    ["eau-potable", "puits"],
    ["eau-potable", "point-eau"],
    ["source", "hameau"],
    ["point-eau", "ville"],
    ["village", "carburant"],
  ])("%s passe avant %s, même plus loin de la route", (meilleur, moins) => {
    const choix = choisir([lieu("b", moins, KM_COUPE, 20), lieu("a", meilleur, KM_COUPE + 3, 900)]);
    expect(choix?.candidat.id).toBe("a");
  });

  it("même type : le plus petit détour, puis le plus près de la coupe idéale", () => {
    expect(choisir([lieu("loin", "camping", KM_COUPE, 800), lieu("pres", "camping", KM_COUPE + 4, 200)])?.candidat.id).toBe("pres");
    expect(choisir([lieu("bord", "camping", KM_COUPE + 3, 210), lieu("coupe", "camping", KM_COUPE + 0.5, 220)])?.candidat.id).toBe("coupe");
  });

  it("détour aller-retour de 2 km au plus par défaut, réglable", () => {
    expect(choisir([lieu("a", "camping", KM_COUPE, 990)])?.detourM).toBeCloseTo(1980, -1);
    expect(choisir([lieu("a", "camping", KM_COUPE, 1010)])).toBeNull();
    expect(choisirLieuEtape(COUPE, [lieu("a", "camping", KM_COUPE, 300)], ROUTE, { detourMaxM: 500 })).toBeNull();
    expect(choisirLieuEtape(COUPE, [lieu("a", "camping", KM_COUPE, 300)], ROUTE, { detourMaxM: -1 })).not.toBeNull();
  });

  it("hors de la fenêtre : écarté même au bord de la route", () => {
    expect(choisir([lieu("a", "camping", KM_COUPE + 10, 0)])).toBeNull();
  });

  it("aller-retour : projeté sur la portion de la fenêtre, pas sur l'autre sens", () => {
    // Aller 30 km vers l'est, retour par une piste parallèle 600 m au nord.
    const route = [...ligne(30).map((p) => ({ lat: p.lat, lon: p.lon })), ...ligne(30).reverse().map((p) => point((p.lon - LON0) * M_PAR_DEGRE_LON / 1000, 600))];
    const coupe: Coupe = { jour: 1, distanceDepuisDepartM: 45_600, point: point(15, 600), indexPoint: 45, fenetreM: [41_000, 50_000] };
    const choix = choisir([lieu("a", "camping", 15, 0)], coupe, route);
    expect(choix?.distanceRouteM).toBeCloseTo(600, -1);
    expect(choix?.positionM).toBeGreaterThanOrEqual(41_000);
    expect(choix?.positionM).toBeLessThanOrEqual(50_000);
  });

  it("raisons lisibles", () => {
    expect(choisir([lieu("a", "camping", 30, 600)])?.raison).toBe("camping à 600 m de la route, km 30");
    expect(choisir([lieu("a", "village", 30, 10)])?.raison).toBe("village au bord de la route, km 30");
    expect(choisirLieuEtape(COUPE, [lieu("a", "carburant", 30, 1500)], ROUTE, { detourMaxM: 4000 })?.raison).toBe("station-service à 1,5 km de la route, km 30");
    expect(choisir([lieu("a", "point-eau", 30, 300)])?.nonVerifie).toBe(true);
    expect(choisir([lieu("a", "source", 30, 300)])).toMatchObject({ nonVerifie: true, raison: "source à 300 m de la route, km 30, eau non vérifiée" });
    expect(choisir([lieu("a", "eau-potable", 30, 300, { nonVerifie: true })])?.raison).toMatch(/, eau non vérifiée$/);
    // OSM dit « potable » : ce n'est jamais présenté comme sûr, même sans nonVerifie dans la source.
    expect(choisir([lieu("a", "eau-potable", 30, 300, { nonVerifie: false })])).toMatchObject({ nonVerifie: true, raison: "point d'eau signalé potable à 300 m de la route, km 30, eau non vérifiée" });
    expect(choisir([lieu("a", "hameau", 30, 300, { nonVerifie: true })])?.raison).toMatch(/, non vérifié$/);
    expect(choisir([lieu("a", "camping", 30, 300)])?.nonVerifie).toBe(false);
  });

  it("candidats invalides, types inconnus, route trop courte : rien", () => {
    expect(choisir([])).toBeNull();
    expect(choisir([lieu("a", "restaurant", KM_COUPE, 0), lieu("b", "camping", KM_COUPE, 0, { nom: "  " }), lieu("c", "camping", KM_COUPE, 0, { lat: 120 })])).toBeNull();
    expect(choisir([lieu("a", "camping", KM_COUPE, 0)], COUPE, [ROUTE[0]])).toBeNull();
  });

  it("à égalité parfaite : l'identifiant départage, quel que soit l'ordre", () => {
    const x = lieu("x", "camping", KM_COUPE, 100);
    const y = { ...x, id: "y" };
    expect(choisir([y, x])?.candidat.id).toBe("x");
    expect(choisir([x, y])?.candidat.id).toBe("x");
  });

  it("vocabulaire des types", () => {
    expect(estTypeLieu("camping")).toBe(true);
    expect(estTypeLieu("toString")).toBe(false);
  });

  it.each([
    [5, "10 m"],
    [604, "600 m"],
    [1234, "1,2 km"],
  ])("distance %d m → %s", (m, texte) => {
    expect(distanceLisible(m)).toBe(texte);
  });
});

/* ---------- Étapes proposées ---------- */

describe("etapesDepuisDecoupage", () => {
  it("sans candidat : un bivouac au point de chaque coupe", () => {
    const { etapes, avertissement } = etapesDepuisDecoupage(DECOUPAGE, [], ROUTE);
    expect(avertissement).toBeNull();
    expect(etapes).toHaveLength(DECOUPAGE.coupes.length);
    etapes.forEach((e, k) => {
      const c = DECOUPAGE.coupes[k];
      expect(e).toMatchObject({ jour: c.jour, sansLieu: true, choix: null, nom: `Bivouac, km ${Math.round(c.distanceDepuisDepartM / 1000)}` });
      expect(distanceMetres(e, c.point)).toBeLessThan(1);
      expect(e.raison).toMatch(/^aucun lieu connu près de la route entre le km \d+ et le km \d+ : bivouac au point de coupe$/);
    });
  });

  it("lieu réel choisi : son nom, sa position, sa raison", () => {
    const camp = lieu("c1", "camping", KM_COUPE, 400, { nom: "Camp de la dune" });
    const [premiere, ...autres] = etapesDepuisDecoupage(DECOUPAGE, [camp], ROUTE).etapes;
    expect(premiere).toMatchObject({ nom: "Camp de la dune", sansLieu: false, jour: 1 });
    expect(premiere.choix?.candidat.id).toBe("c1");
    expect(premiere.raison).toMatch(/^camping à 400 m de la route, km \d+$/);
    expect(distanceMetres(premiere, camp)).toBeLessThan(1);
    expect(autres.every((e) => e.sansLieu)).toBe(true);
  });

  it("jamais deux fois le même lieu, ni deux étapes au même endroit, ni sur le départ", () => {
    const fenetre: [number, number] = [0, 40_000];
    const coupe = (jour: number): Coupe => ({ jour, distanceDepuisDepartM: 20_000, point: point(20), indexPoint: 20, fenetreM: fenetre });
    const decoupage: Decoupage = { journees: [], coupes: [coupe(1), coupe(2), coupe(3)], limites: limitesJournee(), altitudesIncompletes: false };
    const candidats = [
      lieu("depart", "camping", 0, 0),
      lieu("a", "camping", 20, 100),
      lieu("a-bis", "camping", 20, 105),
      lieu("b", "village", 25, 100),
    ];
    const ids = etapesDepuisDecoupage(decoupage, candidats, ROUTE).etapes.map((e) => e.choix?.candidat.id ?? null);
    expect(ids).toEqual(["a", "b", null]);
  });

  it("nom trop long : coupé à la longueur permise", () => {
    expect(nomEtapeLieu("  Camp   du  désert ")).toBe("Camp du désert");
    const long = nomEtapeLieu(`Camp ${"x".repeat(80)}`);
    expect(long).toHaveLength(MAX_LONGUEUR_NOM_ETAPE);
    expect(long.endsWith("…")).toBe(true);
    const [etape] = etapesDepuisDecoupage(DECOUPAGE, [lieu("l", "camping", KM_COUPE, 100, { nom: "N".repeat(90) })], ROUTE).etapes;
    expect(etape).toMatchObject({ sansLieu: false, nom: `${"N".repeat(MAX_LONGUEUR_NOM_ETAPE - 1)}…` });
  });

  it(`plus de ${MAX_ETAPES} coupes : ${MAX_ETAPES} étapes et un avertissement`, () => {
    const route = ligne(110);
    const decoupage = decouperTrajet(route, { maxHeuresParJour: 2 });
    expect(decoupage.coupes.length).toBeGreaterThan(MAX_ETAPES);
    const { etapes, avertissement } = etapesDepuisDecoupage(decoupage, [], route);
    expect(etapes).toHaveLength(MAX_ETAPES);
    expect(avertissement).toContain(`il faudrait ${decoupage.coupes.length} étapes, ${MAX_ETAPES} au plus`);
  });

  it("point de coupe invalide : erreur explicite", () => {
    const coupe: Coupe = { ...COUPE, point: { lat: 200, lon: 0 } };
    const decoupage: Decoupage = { ...DECOUPAGE, coupes: [coupe] };
    expect(() => etapesDepuisDecoupage(decoupage, [], ROUTE)).toThrow(RangeError);
  });
});

describe("journeesAuxEtapes", () => {
  it("sans coupe : les journées du découpage telles quelles", () => {
    const d = decouperTrajet(ligne(10));
    expect(journeesAuxEtapes(d, [], ligne(10))).toBe(d.journees);
  });

  it("sans lieu (bivouacs aux coupes) : mêmes distances et durées que le découpage", () => {
    const { etapes } = etapesDepuisDecoupage(DECOUPAGE, [], ROUTE);
    const journees = journeesAuxEtapes(DECOUPAGE, etapes, ROUTE);
    expect(journees).toHaveLength(DECOUPAGE.journees.length);
    journees.forEach((j, k) => {
      expect(j.distanceM).toBeCloseTo(DECOUPAGE.journees[k].distanceM, 3);
      expect(j.dureeH).toBeCloseTo(DECOUPAGE.journees[k].dureeH, 6);
    });
  });

  it("un lieu à 3 km après la coupe : la journée qui s'y termine fait 3 km de plus, la suivante 3 km de moins", () => {
    const { etapes } = etapesDepuisDecoupage(DECOUPAGE, [lieu("a", "camping", KM_COUPE + 3, 100)], ROUTE);
    expect(etapes[0].sansLieu).toBe(false);
    const journees = journeesAuxEtapes(DECOUPAGE, etapes, ROUTE);
    const position = etapes[0].choix?.positionM ?? 0;
    expect(position).toBeGreaterThan(COUPE.distanceDepuisDepartM + 2900);
    expect(journees[0].finM).toBeCloseTo(position, 3);
    expect(journees[0].distanceM).toBeCloseTo(position, 3);
    expect(journees[0].dureeH).toBeGreaterThan(DECOUPAGE.journees[0].dureeH);
    expect(journees[1].debutM).toBeCloseTo(position, 3);
    expect(somme(journees.map((j) => j.distanceM))).toBeCloseTo(total(ROUTE).distanceM, 3);
    expect(somme(journees.map((j) => j.dureeH))).toBeCloseTo(total(ROUTE).dureeH, 6);
  });

  it("au-delà de MAX_ETAPES : les coupes sans étape gardent leur position, tout le trajet reste couvert", () => {
    const longue = ligne(700, 5);
    const d = decouperTrajet(longue);
    const { etapes } = etapesDepuisDecoupage(d, [], longue);
    expect(etapes).toHaveLength(MAX_ETAPES);
    const journees = journeesAuxEtapes(d, etapes, longue);
    expect(journees).toHaveLength(d.journees.length);
    expect(journees.at(-1)?.finM).toBeCloseTo(total(longue).distanceM, 3);
  });
});
