import { describe, expect, it } from "vitest";
import type { PointGps } from "@/lib/domain/trajet";
import { ARRET_S, avancer, VITESSE_MAX_MS, messageAlerte, preparerRoute, type Progression, type Releve } from "./progression";

/** Point décalé de `est` et `nord` mètres (données de test, Namib). */
const O = { lat: -24.7, lon: 15.3 };
const decale = (est: number, nord: number): PointGps => ({ lat: O.lat + nord / 111_195, lon: O.lon + est / (111_195 * Math.cos((O.lat * Math.PI) / 180)) });

/** 2 km vers l'est, un point tous les 100 m, une étape à 1 km. */
const ROUTE = preparerRoute(
  Array.from({ length: 21 }, (_, i) => decale(i * 100, 0)),
  [{ ...decale(1000, 0), nom: "Puits" }],
  [],
);

const releve = (est: number, nord: number, s: number, precisionM: number | null = 5): Releve => ({ position: decale(est, nord), precisionM, mesureeLe: new Date(s * 1000) });

/** Enchaîne des relevés [est, nord, seconde]. */
function suite(releves: [number, number, number][], depart: Progression | null = null): Progression {
  return releves.reduce<Progression | null>((p, [e, n, s]) => avancer(p, releve(e, n, s), ROUTE), depart) as Progression;
}

describe("preparerRoute", () => {
  it("place les étapes et calcule les cumuls une fois", () => {
    expect(ROUTE.cumuls).toHaveLength(21);
    expect(ROUTE.etapes[0].distanceDepuisDepartM).toBeCloseTo(1000, -1);
    expect(ROUTE.manoeuvres).toEqual([]);
  });
});

describe("avancer : mouvement", () => {
  it("n'a ni vitesse ni cap au premier relevé", () => {
    const p = suite([[0, 0, 0]]);
    expect(p.mouvement).toMatchObject({ vitesseMs: null, capGps: null });
    expect(p.prochaine?.etape.nom).toBe("Puits");
    expect(p.mesureMs).toBe(0);
  });

  it("mesure la vitesse le long de la route et le cap du déplacement", () => {
    const p = suite([
      [0, 0, 0],
      [20, 0, 10],
    ]);
    expect(p.mouvement.vitesseMs).toBeCloseTo(2, 1);
    expect(p.mouvement.capGps).toBeCloseTo(90, 0);
  });

  it("ignore le bruit d'un GPS immobile", () => {
    const p = suite([
      [0, 0, 0],
      [4, 3, 5],
      [-3, 2, 10],
    ]);
    expect(p.mouvement.vitesseMs).toBeNull();
    // La précision annoncée compte aussi : 15 m de saut avec ±30 m n'est pas un déplacement.
    const imprecis = avancer(suite([[0, 0, 0]]), releve(15, 0, 5, 30), ROUTE);
    expect(imprecis.mouvement.vitesseMs).toBeNull();
  });

  it("ignore un relevé plus ancien ou de même heure", () => {
    const p = suite([
      [0, 0, 10],
      [50, 0, 10],
    ]);
    expect(p.mouvement.vitesseMs).toBeNull();
  });

  it("passe à l'arrêt après 30 s sans bouger, puis repart sur la vitesse mesurée", () => {
    const arret = suite([
      [0, 0, 0],
      [20, 0, 10],
      [22, 0, 10 + ARRET_S],
    ]);
    expect(arret.mouvement).toMatchObject({ vitesseMs: 0, capGps: null });
    const reprise = suite([[42, 0, 20 + ARRET_S]], arret);
    expect(reprise.mouvement.vitesseMs).toBeCloseTo(2, 1);
  });

  it("ignore un saut du GPS impossible à pied, puis mesure depuis le nouveau point", () => {
    const avant = suite([
      [0, 0, 0],
      [20, 0, 10],
    ]);
    // 1 km en 5 s sur la route (200 m/s) : ni la vitesse ni le cap ne changent, l'ancre passe au nouveau point.
    const saut = suite([[1020, 0, 15]], avant);
    expect(saut.mouvement).toMatchObject({ vitesseMs: avant.mouvement.vitesseMs, capGps: avant.mouvement.capGps });
    expect(saut.mouvement.ancre.parcourueM).toBeCloseTo(1020, -1);
    // Le pas suivant, normal, se mesure depuis le point du saut (2 m/s), pas depuis l'ancre d'avant.
    const ensuite = suite([[1040, 0, 25]], saut);
    expect(ensuite.mouvement.vitesseMs).toBeCloseTo(2, 1);
    // Premier relevé précis loin du relevé par antenne : pas de vitesse inventée, l'heure reste sur la vitesse prévue.
    const premier = suite([
      [0, 0, 0],
      [500, 0, 5],
    ]);
    expect(premier.mouvement.vitesseMs).toBeNull();
    expect(VITESSE_MAX_MS).toBeGreaterThan(3);
  });

  it("prend le déplacement brut hors itinéraire", () => {
    const p = suite([
      [500, 200, 0],
      [500, 230, 10],
    ]);
    expect(p.mouvement.vitesseMs).toBeCloseTo(3, 1);
    expect(p.mouvement.capGps).toBeCloseTo(0, 0);
  });
});

describe("avancer : alertes", () => {
  it("alerte une seule fois à la sortie de l'itinéraire, avec hystérésis", () => {
    const sortie = suite([
      [100, 0, 0],
      [150, 50, 10],
    ]);
    expect(sortie.hors).toBe(true);
    expect(sortie.alerte).toMatchObject({ genre: "hors", numero: 1 });
    // 30 m : sous le seuil (40) mais au-dessus de 60 % : on reste hors, sans nouvelle alerte.
    const limite = suite([[160, 30, 20]], sortie);
    expect(limite.hors).toBe(true);
    expect(limite.alerte?.numero).toBe(1);
    const retour = suite([[170, 5, 30]], limite);
    expect(retour.hors).toBe(false);
    const ressortie = suite([[180, 60, 40]], retour);
    expect(ressortie.alerte).toMatchObject({ genre: "hors", numero: 2 });
  });

  it("n'alerte pas tant que l'explorateur n'a jamais rejoint la route", () => {
    const p = suite([[0, 300, 0]]);
    expect(p.hors).toBe(true);
    expect(p.dejaSurRoute).toBe(false);
    expect(p.alerte).toBeNull();
    // Il rejoint la route depuis l'extérieur : aucune alerte en arrivant sur la ligne.
    const rejointe = suite([
      [0, 30, 60],
      [0, 10, 70],
    ], p);
    expect(rejointe.hors).toBe(false);
    expect(rejointe.dejaSurRoute).toBe(true);
    expect(rejointe.alerte).toBeNull();
    // Puis il en sort vraiment : première alerte.
    expect(suite([[50, 60, 80]], rejointe).alerte).toMatchObject({ genre: "hors", numero: 1 });
  });

  it("alerte une fois à l'approche d'une étape, même si la distance oscille", () => {
    const approche = suite([
      [700, 0, 0],
      [820, 0, 60],
    ]);
    expect(approche.alerte).toMatchObject({ genre: "etape", nomEtape: "Puits", numero: 1 });
    expect(approche.alerte?.cle).toMatch(/^etape:/);
    const recul = suite([
      [790, 0, 70],
      [815, 0, 80],
    ], approche);
    expect(recul.alerte?.numero).toBe(1);
  });

  it("après un recalcul, ne réannonce pas une étape déjà annoncée, mais annonce la nouvelle arrivée", () => {
    const approche = suite([
      [700, 0, 0],
      [820, 0, 60],
    ]);
    expect(approche.alerte).toMatchObject({ genre: "etape", numero: 1 });
    // Route recalculée depuis 820 m : il ne reste que le Puits, à l'index 0 de la nouvelle liste.
    const recalculee = preparerRoute(
      Array.from({ length: 13 }, (_, i) => decale(820 + i * 100, 0)),
      [{ ...decale(1000, 0), nom: "Puits" }],
      [],
    );
    const apres = avancer(null, releve(830, 0, 70), recalculee, approche);
    expect(apres.alerte).toBe(approche.alerte);
    const fin = avancer(apres, releve(2010, 0, 900), recalculee);
    expect(fin.alerte).toMatchObject({ genre: "arrivee", numero: 2 });
  });

  it("au recalcul, oublie la sortie et l'arrivée de l'ancienne route", () => {
    const arrivee = suite([[1990, 0, 0]]);
    const sortie = suite([
      [100, 0, 0],
      [150, 50, 10],
    ]);
    const recalculee = preparerRoute([decale(150, 50), decale(150, 500)], [], []);
    expect(avancer(null, releve(150, 60, 20), recalculee, arrivee).alertees).toEqual([]);
    expect(avancer(null, releve(150, 60, 20), recalculee, sortie).alertees).toEqual([]);
  });

  it("alerte l'arrivée et la garde", () => {
    const p = suite([
      [1500, 0, 0],
      [1990, 0, 300],
    ]);
    expect(p.arrive).toBe(true);
    expect(p.alerte).toMatchObject({ genre: "arrivee", numero: 1 });
    const encore = suite([[1960, 0, 330]], p);
    expect(encore.arrive).toBe(true);
    expect(encore.alerte?.numero).toBe(1);
  });
});

describe("messageAlerte", () => {
  it("rédige une phrase courte par alerte", () => {
    expect(messageAlerte(null, null)).toBe("");
    expect(messageAlerte({ genre: "arrivee", cle: "arrivee", numero: 1, nomEtape: null }, "Sesriem")).toBe("Tu es arrivé : Sesriem.");
    expect(messageAlerte({ genre: "arrivee", cle: "arrivee", numero: 1, nomEtape: null }, null)).toBe("Tu es arrivé.");
    expect(messageAlerte({ genre: "hors", cle: "hors", numero: 1, nomEtape: null }, null)).toMatch(/^Hors itinéraire/);
    expect(messageAlerte({ genre: "etape", cle: "etape:0", numero: 1, nomEtape: "Puits" }, null)).toBe("Étape Puits à moins de 200 m.");
    expect(messageAlerte({ genre: "etape", cle: "etape:0", numero: 1, nomEtape: null }, null)).toBe("Prochaine étape à moins de 200 m.");
  });
});
