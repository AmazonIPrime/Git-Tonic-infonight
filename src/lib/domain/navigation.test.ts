import { describe, expect, it } from "vitest";
import { distanceMetres, type PointGps } from "@/lib/domain/trajet";
import {
  capVers,
  cardinal,
  choisirInstruction,
  cumulsMetres,
  directionRelative,
  ecartAngulaire,
  estimerArrivee,
  formaterCap,
  formaterDistanceNav,
  formaterDureeNav,
  formaterHeure,
  lireManoeuvresOsrm,
  lisserCap,
  lisserVitesse,
  normaliserCap,
  phraseInstruction,
  placerEtapes,
  placerManoeuvres,
  pointLeLong,
  PRECISION_FIABLE_MAX_M,
  prochaineEtape,
  seuilHorsItineraire,
  suivreItineraire,
  texteManoeuvre,
  vitesseTheorique,
  type ManoeuvreNav,
} from "./navigation";

/** Point décalé de `est` et `nord` mètres depuis une origine dans le Namib (données de test). */
const ORIGINE = { lat: -24.7, lon: 15.3 };
const M_PAR_DEGRE = 111_195;
function decale(est: number, nord: number, o: PointGps = ORIGINE): PointGps {
  return { lat: o.lat + nord / M_PAR_DEGRE, lon: o.lon + est / (M_PAR_DEGRE * Math.cos((o.lat * Math.PI) / 180)) };
}

/** Ligne droite vers l'est : 10 points tous les 100 m (900 m). */
const DROITE = Array.from({ length: 10 }, (_, i) => decale(i * 100, 0));
/** Route coudée : 500 m vers l'est puis 500 m vers le nord. */
const COUDEE = [decale(0, 0), decale(250, 0), decale(500, 0), decale(500, 250), decale(500, 500)];

describe("suivreItineraire", () => {
  it("situe une position sur une route droite", () => {
    const e = suivreItineraire(DROITE, decale(350, 10));
    expect(e.indexSegment).toBe(3);
    expect(e.ecartM).toBeCloseTo(10, 0);
    expect(e.horsItineraire).toBe(false);
    expect(e.distanceParcourueM).toBeCloseTo(350, -1);
    expect(e.distanceRestanteM).toBeCloseTo(550, -1);
    expect(e.distanceTotaleM).toBeCloseTo(900, -1);
    expect(e.progression).toBeCloseTo(350 / 900, 2);
    expect(e.arrivee).toBe(false);
    expect(e.indexAncre).toBe(3);
    expect(distanceMetres(e.pointProjete, decale(350, 0))).toBeLessThan(1);
  });

  it("suit une route coudée après le virage", () => {
    const e = suivreItineraire(COUDEE, decale(505, 300), { indexPrecedent: 1 });
    expect(e.indexSegment).toBe(3);
    expect(e.distanceParcourueM).toBeCloseTo(800, -1);
  });

  it("refuse une route de moins de deux points", () => {
    expect(() => suivreItineraire([ORIGINE], ORIGINE)).toThrow(RangeError);
  });

  it("signale une position hors itinéraire, avec un seuil élargi par une mauvaise précision", () => {
    const loin = suivreItineraire(DROITE, decale(400, 120));
    expect(loin.horsItineraire).toBe(true);
    expect(loin.ecartM).toBeCloseTo(120, 0);
    expect(loin.seuilHorsM).toBe(40);
    // Hors itinéraire : l'ancre ne bouge pas.
    expect(loin.indexAncre).toBeNull();
    expect(suivreItineraire(DROITE, decale(400, 120), { indexPrecedent: 2 }).indexAncre).toBe(2);
    const imprecis = suivreItineraire(DROITE, decale(400, 60), { precisionM: 50 });
    expect(imprecis.seuilHorsM).toBe(100);
    expect(imprecis.horsItineraire).toBe(false);
  });

  it("calcule le seuil hors itinéraire", () => {
    expect(seuilHorsItineraire(null)).toBe(40);
    expect(seuilHorsItineraire(undefined)).toBe(40);
    expect(seuilHorsItineraire(10)).toBe(40);
    expect(seuilHorsItineraire(30)).toBe(60);
  });

  it("ne saute pas sur le second passage d'une route en huit", () => {
    // Aller vers l'est sur 1 km, boucle au nord, puis retour qui recoupe l'aller à 500 m du départ (sens nord-sud).
    const huit = [decale(0, 0), decale(500, 0), decale(1000, 0), decale(1000, 1000), decale(500, 1000), decale(500, -1000), decale(0, -1000)];
    const surAller = decale(497, 3);
    const premier = suivreItineraire(huit, surAller);
    expect(premier.indexSegment).toBe(0);
    expect(premier.distanceParcourueM).toBeLessThan(600);
    // Plus loin sur la route (relevé précédent sur le retour), le même endroit est le second passage.
    const second = suivreItineraire(huit, surAller, { indexPrecedent: 4 });
    expect(second.indexSegment).toBe(4);
    expect(second.distanceParcourueM).toBeGreaterThan(3000);
  });

  it("ne repart pas en arrière sur un aller-retour par le même chemin", () => {
    const allerRetour = [decale(0, 0), decale(300, 0), decale(600, 0), decale(300, 0), decale(0, 0)];
    const auRetour = suivreItineraire(allerRetour, decale(250, 5), { indexPrecedent: 2 });
    expect(auRetour.indexSegment).toBe(3);
    expect(auRetour.distanceParcourueM).toBeCloseTo(950, -1);
  });

  it("revient de quelques segments si l'explorateur a reculé", () => {
    const e = suivreItineraire(DROITE, decale(250, 0), { indexPrecedent: 5 });
    expect(e.indexSegment).toBe(2);
    expect(e.horsItineraire).toBe(false);
  });

  it("retrouve l'explorateur revenu loin en arrière SUR la route, sans le dire hors itinéraire", () => {
    // Tracé OSRM dense : un point tous les 5 m. Trois segments ne font que 15 m.
    const dense = Array.from({ length: 101 }, (_, i) => decale(i * 5, 0));
    const e = suivreItineraire(dense, decale(52, 1), { indexPrecedent: 40 });
    expect(e.horsItineraire).toBe(false);
    expect(e.indexSegment).toBe(10);
    expect(e.distanceParcourueM).toBeCloseTo(52, -1);
    expect(e.indexAncre).toBe(10);
    // Sur la droite de 100 m en 100 m aussi : 3,5 segments en arrière, on est sur la ligne.
    expect(suivreItineraire(DROITE, decale(150, 0), { indexPrecedent: 5 })).toMatchObject({ horsItineraire: false, indexSegment: 1 });
  });

  it("en revenant en arrière, prend le passage le plus récent d'une route en huit", () => {
    const huit = [decale(0, 0), decale(500, 0), decale(1000, 0), decale(1000, 1000), decale(500, 1000), decale(500, -1000), decale(0, -1000)];
    const suite = [...huit, decale(-500, -1000), decale(-1000, -1000), decale(-1500, -1000)];
    // Relevé précédent loin après le huit ; l'explorateur est revenu au croisement (deux passages possibles) :
    // c'est le second passage (segment 4), le plus récent, pas le tout premier segment de la route.
    const e = suivreItineraire(suite, decale(502, 2), { indexPrecedent: 8 });
    expect(e.horsItineraire).toBe(false);
    expect(e.indexSegment).toBe(4);
  });

  it("ne fait pas avancer l'ancre ni ne déclare l'arrivée sur un relevé trop imprécis", () => {
    const boucle = [decale(0, 0), decale(500, 0), decale(500, 500), decale(0, 500), decale(0, 10)];
    // Premier relevé par antenne (± 1,5 km) : il ne doit pas placer l'explorateur au milieu de la boucle...
    const grossier = suivreItineraire(boucle, decale(480, 480), { precisionM: 1500 });
    expect(grossier.indexAncre).toBeNull();
    // ... sinon le relevé précis suivant, au camp, serait pris pour l'arrivée.
    const auCamp = suivreItineraire(boucle, decale(3, 3), { precisionM: 5, indexPrecedent: grossier.indexAncre });
    expect(auCamp.arrivee).toBe(false);
    expect(auCamp.indexSegment).toBe(0);
    // Près de l'arrivée, un relevé imprécis ne suffit pas à conclure.
    expect(suivreItineraire(DROITE, decale(895, 0), { precisionM: 400 }).arrivee).toBe(false);
    expect(suivreItineraire(DROITE, decale(895, 0), { precisionM: PRECISION_FIABLE_MAX_M }).arrivee).toBe(true);
  });

  it("prend le segment le plus proche quand tout est loin", () => {
    const e = suivreItineraire(DROITE, decale(950, 500), { indexPrecedent: 0 });
    expect(e.horsItineraire).toBe(true);
    expect(e.indexSegment).toBe(8);
  });

  it("accepte un index précédent hors bornes", () => {
    expect(suivreItineraire(DROITE, decale(850, 0), { indexPrecedent: 99 }).indexSegment).toBe(8);
    expect(suivreItineraire(DROITE, decale(50, 0), { indexPrecedent: -4 }).indexSegment).toBe(0);
  });

  it("déclare l'arrivée près du dernier point", () => {
    const e = suivreItineraire(DROITE, decale(890, 5));
    expect(e.arrivee).toBe(true);
    expect(e.distanceRestanteM).toBeLessThan(15);
  });

  it("ne déclare pas l'arrivée au départ d'une boucle qui revient au camp", () => {
    const boucle = [decale(0, 0), decale(500, 0), decale(500, 500), decale(0, 500), decale(0, 10)];
    expect(suivreItineraire(boucle, decale(5, 2)).arrivee).toBe(false);
    expect(suivreItineraire(boucle, decale(0, 15), { indexPrecedent: 3 }).arrivee).toBe(true);
  });

  it("supporte des points répétés et une route de longueur nulle", () => {
    const e = suivreItineraire([ORIGINE, ORIGINE], decale(3, 0));
    expect(e.progression).toBe(1);
    expect(e.distanceTotaleM).toBe(0);
    expect(e.arrivee).toBe(true);
  });

  it("reste continu de part et d'autre de l'antiméridien", () => {
    const route = [{ lat: 0, lon: 179.999 }, { lat: 0, lon: -179.999 }];
    const e = suivreItineraire(route, { lat: 0.0001, lon: 180 });
    expect(e.ecartM).toBeLessThan(20);
    expect(e.distanceParcourueM).toBeCloseTo(111, -1);
  });

  it("réutilise des cumuls déjà calculés", () => {
    const cumuls = cumulsMetres(DROITE);
    expect(cumuls[0]).toBe(0);
    expect(suivreItineraire(DROITE, decale(450, 0), { cumuls }).distanceParcourueM).toBeCloseTo(450, -1);
  });
});

describe("pointLeLong", () => {
  const cumuls = cumulsMetres(COUDEE);
  it("interpole le long de la route et borne aux extrémités", () => {
    expect(distanceMetres(pointLeLong(COUDEE, cumuls, 600), decale(500, 100))).toBeLessThan(2);
    expect(pointLeLong(COUDEE, cumuls, -5)).toBe(COUDEE[0]);
    expect(pointLeLong(COUDEE, cumuls, 5000)).toBe(COUDEE[4]);
  });
  it("passe un segment de longueur nulle", () => {
    const route = [ORIGINE, ORIGINE, decale(100, 0)];
    expect(distanceMetres(pointLeLong(route, cumulsMetres(route), 50), decale(50, 0))).toBeLessThan(0.01);
  });
});

describe("étapes", () => {
  const etapes = [
    { ...decale(250, 0), nom: "Puits" },
    { ...decale(500, 250), nom: "Dune 45" },
  ];
  const placees = placerEtapes(COUDEE, etapes);

  it("place les étapes le long de la route", () => {
    expect(placees[0].distanceDepuisDepartM).toBeCloseTo(250, -1);
    expect(placees[1].distanceDepuisDepartM).toBeCloseTo(750, -1);
  });

  it("donne la prochaine étape et la distance le long de la route", () => {
    expect(prochaineEtape(placees, { distanceParcourueM: 100 })).toMatchObject({ index: 0, etape: { nom: "Puits" } });
    expect(prochaineEtape(placees, { distanceParcourueM: 100 })?.distanceM).toBeCloseTo(150, -1);
    // À moins de 25 m d'une étape, elle est atteinte : on passe à la suivante.
    expect(prochaineEtape(placees, { distanceParcourueM: 240 })?.index).toBe(1);
    expect(prochaineEtape(placees, { distanceParcourueM: 900 })).toBeNull();
    expect(prochaineEtape([], { distanceParcourueM: 0 })).toBeNull();
  });
});

describe("caps et directions", () => {
  it("calcule le cap entre deux points", () => {
    expect(capVers(ORIGINE, decale(0, 100))).toBeCloseTo(0, 0);
    expect(capVers(ORIGINE, decale(100, 0))).toBeCloseTo(90, 0);
    expect(capVers(ORIGINE, decale(0, -100))).toBeCloseTo(180, 0);
    expect(capVers(ORIGINE, decale(-100, 0))).toBeCloseTo(270, 0);
  });

  it("normalise et compare des angles", () => {
    expect(normaliserCap(-10)).toBe(350);
    expect(normaliserCap(370)).toBe(10);
    expect(normaliserCap(-1e-14)).toBe(0);
    expect(ecartAngulaire(1, 359)).toBe(2);
    expect(ecartAngulaire(359, 1)).toBe(-2);
    expect(ecartAngulaire(180, 0)).toBe(180);
  });

  it("traduit l'écart en consigne sur 8 secteurs", () => {
    expect(directionRelative(1, 359)).toBe("tout droit");
    expect(directionRelative(40, 0)).toBe("légèrement à droite");
    expect(directionRelative(90, 0)).toBe("à droite");
    expect(directionRelative(135, 0)).toBe("nettement à droite");
    expect(directionRelative(180, 0)).toBe("demi-tour");
    expect(directionRelative(0, 135)).toBe("nettement à gauche");
    expect(directionRelative(0, 90)).toBe("à gauche");
    expect(directionRelative(0, 40)).toBe("légèrement à gauche");
  });

  it("donne les points cardinaux et le cap écrit", () => {
    expect(cardinal(0)).toBe("nord");
    expect(cardinal(359)).toBe("nord");
    expect(cardinal(245)).toBe("sud-ouest");
    expect(cardinal(100)).toBe("est");
    expect(formaterCap(245.4)).toBe("Cap 245° sud-ouest");
    expect(formaterCap(359.7)).toBe("Cap 0° nord");
  });

  it("lisse les caps par moyenne circulaire", () => {
    expect(lisserCap([359, 1])).toBeCloseTo(0, 5);
    expect(lisserCap([350, 10, 0])).toBeCloseTo(0, 5);
    expect(lisserCap([80, 100])).toBeCloseTo(90, 5);
    expect(lisserCap([])).toBeNull();
    expect(lisserCap([0, 180])).toBeNull();
  });
});

describe("estimerArrivee", () => {
  const maintenant = new Date(2026, 11, 4, 14, 0);

  it("prend la vitesse mesurée quand l'explorateur avance", () => {
    const e = estimerArrivee(3600, 1, 2, maintenant);
    expect(e).toMatchObject({ dureeS: 3600, source: "mesuree" });
    expect(e?.heure).toEqual(new Date(2026, 11, 4, 15, 0));
  });

  it("prend la vitesse théorique à l'arrêt ou sans mesure", () => {
    expect(estimerArrivee(1800, 0.1, 1, maintenant)).toMatchObject({ dureeS: 1800, source: "theorique" });
    expect(estimerArrivee(1800, null, 1, maintenant)).toMatchObject({ source: "theorique" });
    expect(estimerArrivee(-5, null, 1, maintenant)?.dureeS).toBe(0);
  });

  it("n'invente rien sans aucune vitesse", () => {
    expect(estimerArrivee(1000, null, null, maintenant)).toBeNull();
    expect(estimerArrivee(1000, 0, 0, maintenant)).toBeNull();
    expect(estimerArrivee(1000, Number.NaN, Number.POSITIVE_INFINITY, maintenant)).toBeNull();
  });

  it("déduit la vitesse théorique du résumé du trajet", () => {
    expect(vitesseTheorique({ distanceM: 3600, dureeH: 1 })).toBe(1);
    expect(vitesseTheorique({ distanceM: 1000, dureeH: 0 })).toBeNull();
    expect(vitesseTheorique({ distanceM: 0, dureeH: 1 })).toBeNull();
  });

  it("lisse la vitesse mesurée", () => {
    expect(lisserVitesse(null, 1.2)).toBeCloseTo(1.2, 9);
    expect(lisserVitesse(1, 2)).toBeCloseTo(1.3, 5);
    expect(lisserVitesse(1, 2, 0.5)).toBeCloseTo(1.5, 9);
  });
});

const manoeuvre = (type: string, modificateur: string | null, nom = ""): ManoeuvreNav => ({ point: ORIGINE, type, modificateur, nom });

describe("manœuvres", () => {
  it("écrit les manœuvres en clair", () => {
    expect(texteManoeuvre(manoeuvre("turn", "left", "Piste C14"))).toBe("Tourner à gauche sur Piste C14");
    expect(texteManoeuvre(manoeuvre("turn", "slight right"))).toBe("Tourner légèrement à droite");
    expect(texteManoeuvre(manoeuvre("new name", "straight"))).toBe("Continuer tout droit");
    expect(texteManoeuvre(manoeuvre("roundabout", "right"))).toBe("Prendre le rond-point");
    expect(texteManoeuvre(manoeuvre("depart", null, "Piste D707"))).toBe("Partir sur Piste D707");
    expect(texteManoeuvre(manoeuvre("arrive", null, "Sesriem"))).toBe("Arrivée");
    expect(texteManoeuvre(manoeuvre("continue", null))).toBe("Continuer");
    expect(texteManoeuvre(manoeuvre("turn", "inconnu"))).toBe("Continuer");
  });

  it("lit les manœuvres d'une réponse OSRM", () => {
    const json = {
      routes: [
        {
          legs: [
            {
              steps: [
                { name: " Piste C14 ", maneuver: { location: [15.3, -24.7], type: "depart" } },
                { name: "", maneuver: { location: [15.31, -24.71], type: "turn", modifier: "left" } },
                { maneuver: { location: [999, 0], type: "turn" } },
                { maneuver: { location: [15.3, -24.7] } },
                { maneuver: "invalide" },
                null,
              ],
            },
            "jambe invalide",
            { steps: [{ name: "Sesriem", maneuver: { location: [15.32, -24.72], type: "arrive" } }] },
          ],
        },
      ],
    };
    expect(lireManoeuvresOsrm(json)).toEqual([
      { point: { lat: -24.7, lon: 15.3 }, type: "depart", modificateur: null, nom: "Piste C14" },
      { point: { lat: -24.71, lon: 15.31 }, type: "turn", modificateur: "left", nom: "" },
      { point: { lat: -24.72, lon: 15.32 }, type: "arrive", modificateur: null, nom: "Sesriem" },
    ]);
  });

  it("renvoie une liste vide pour une réponse OSRM inexploitable", () => {
    expect(lireManoeuvresOsrm(null)).toEqual([]);
    expect(lireManoeuvresOsrm({ routes: [] })).toEqual([]);
    expect(lireManoeuvresOsrm({ routes: [{ legs: "non" }] })).toEqual([]);
  });

  it("choisit la prochaine manœuvre, sinon un cap", () => {
    const placees = placerManoeuvres(COUDEE, [
      { ...manoeuvre("depart", null), point: decale(0, 0) },
      { ...manoeuvre("turn", "left", "Piste C14"), point: decale(500, 0) },
    ]);
    const avant = choisirInstruction({ distanceParcourueM: 100 }, placees, { cap: 90, distanceM: 900 });
    expect(avant).toMatchObject({ genre: "manoeuvre", texte: "Tourner à gauche sur Piste C14" });
    expect(avant.distanceM).toBeCloseTo(400, -1);
    expect(phraseInstruction(avant)).toBe("Tourner à gauche sur Piste C14, 400 m");
    const apres = choisirInstruction({ distanceParcourueM: 600 }, placees, { cap: 245, distanceM: 1200 });
    expect(apres).toEqual({ genre: "cap", texte: "Cap 245° sud-ouest", distanceM: 1200, cap: 245 });
    expect(phraseInstruction(apres)).toBe("Cap 245° sud-ouest, 1,2 km");
    expect(choisirInstruction({ distanceParcourueM: 0 }, [], { cap: -90, distanceM: -3 })).toMatchObject({ cap: 270, distanceM: 0 });
  });
});

describe("formats", () => {
  it("écrit les distances", () => {
    expect(formaterDistanceNav(8.4)).toBe("8 m");
    expect(formaterDistanceNav(-3)).toBe("0 m");
    expect(formaterDistanceNav(847)).toBe("850 m");
    expect(formaterDistanceNav(996)).toBe("1,0 km");
    expect(formaterDistanceNav(1234)).toBe("1,2 km");
    expect(formaterDistanceNav(12_400)).toBe("12 km");
  });

  it("écrit les durées", () => {
    expect(formaterDureeNav(20)).toBe("moins d'1 min");
    expect(formaterDureeNav(12 * 60)).toBe("12 min");
    expect(formaterDureeNav(65 * 60)).toBe("1 h 05");
    expect(formaterDureeNav(120 * 60)).toBe("2 h 00");
  });

  it("écrit l'heure locale", () => {
    expect(formaterHeure(new Date(2026, 11, 4, 14, 5))).toBe("14 h 05");
    expect(formaterHeure(new Date(2026, 11, 4, 9, 30))).toBe("9 h 30");
  });
});
