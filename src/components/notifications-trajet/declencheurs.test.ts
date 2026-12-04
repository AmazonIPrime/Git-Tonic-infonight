import { describe, expect, it } from "vitest";
import type { Navigation } from "@/components/navigation-gps/use-navigation";
import { detecter, instantane, cleEtape, type Instantane } from "./declencheurs";

const REPOS = { enCours: false, erreur: null };

function etat(extra: Partial<Instantane> = {}): Instantane {
  return {
    statut: "en-route",
    manoeuvre: null,
    etapeProche: null,
    etapes: [],
    distanceRestanteM: 3000,
    recalcul: REPOS,
    erreurGps: null,
    precisionM: 8,
    chaleur: null,
    ...extra,
  };
}
const virage = (distanceM: number, cle = "-24.7,15.3,turn") => ({ cle, texte: "Tourner à gauche sur Piste C14", distanceM });
const cles = (avant: Instantane | null, apres: Instantane) => detecter(avant, apres).map((e) => e.cle);

describe("déclencheurs : manœuvre", () => {
  it("annonce la manœuvre à 200 m puis à 50 m, une seule fois chacune", () => {
    expect(cles(etat(), etat({ manoeuvre: virage(250) }))).toEqual([]);
    const [a200] = detecter(etat(), etat({ manoeuvre: virage(199) }));
    expect(a200).toMatchObject({ cle: "manoeuvre:-24.7,15.3,turn:200", niveau: "info", titre: "Tourner à gauche sur Piste C14", detail: "Dans 200 m", unique: true });
    const [a50] = detecter(etat(), etat({ manoeuvre: virage(48) }));
    expect(a50).toMatchObject({ cle: "manoeuvre:-24.7,15.3,turn:50", niveau: "important", detail: "Dans 50 m" });
  });

  it("démarrer à moins de 50 m n'annonce que le seuil le plus serré, et pas sans manœuvre", () => {
    expect(cles(null, etat({ manoeuvre: virage(30) }))).toEqual(["manoeuvre:-24.7,15.3,turn:50"]);
    expect(cles(null, etat())).toEqual([]);
  });

  it("deux manœuvres successives ont chacune leurs annonces", () => {
    expect(cles(null, etat({ manoeuvre: virage(150, "b") }))).toEqual(["manoeuvre:b:200"]);
  });
});

describe("déclencheurs : étapes", () => {
  const camp = { lat: -24.71, lon: 15.31, nom: "Camp 2" };
  it("annonce l'étape approchée, déjà signalée par la vibration et l'annonce vocale de la navigation", () => {
    const e = detecter(null, etat({ etapeProche: { cle: cleEtape(camp), nom: "Camp 2", distanceM: 180 } }));
    expect(e).toEqual([expect.objectContaining({ titre: "Étape Camp 2", detail: "À moins de 200 m", unique: true, dejaSignalee: true })]);
    expect(cles(null, etat({ etapeProche: { cle: cleEtape(camp), nom: "Camp 2", distanceM: 800 } }))).toEqual([]);
  });

  it("annonce l'étape atteinte quand elle sort des étapes restantes, par identité", () => {
    const a = { cle: "1,1,A", nom: "A" };
    const b = { cle: "2,2,B", nom: "B" };
    expect(detecter(etat({ etapes: [a, b] }), etat({ etapes: [b] }))).toEqual([expect.objectContaining({ cle: "etape-atteinte:1,1,A", titre: "Étape atteinte : A", unique: true })]);
    // Une étape ajoutée en route, ou une liste recalculée à l'identique, n'est pas une étape atteinte.
    expect(cles(etat({ etapes: [b] }), etat({ etapes: [a, b] }))).toEqual([]);
    expect(cles(etat({ etapes: [a, b] }), etat({ etapes: [a, b] }))).toEqual([]);
  });
});

describe("déclencheurs : hors itinéraire et recalcul", () => {
  it("signale la sortie de l'itinéraire, puis le retour", () => {
    const e = detecter(etat(), etat({ statut: "hors-itineraire" }));
    expect(e).toEqual([expect.objectContaining({ cle: "hors-itineraire", niveau: "important", dejaSignalee: true })]);
    expect(cles(etat({ statut: "hors-itineraire" }), etat({ statut: "hors-itineraire" }))).toEqual([]);
    expect(cles(etat({ statut: "hors-itineraire" }), etat())).toEqual(["retour-itineraire"]);
  });

  it("suit le recalcul : en cours, puis nouvel itinéraire, ou impossible avec la raison", () => {
    const enCours = etat({ statut: "hors-itineraire", recalcul: { enCours: true, erreur: null } });
    expect(cles(etat({ statut: "hors-itineraire" }), enCours)).toEqual(["recalcul"]);
    expect(detecter(enCours, etat())).toEqual([expect.objectContaining({ cle: "recalcul", titre: "Nouvel itinéraire calculé", niveau: "info" })]);
    const echec = etat({ statut: "hors-itineraire", recalcul: { enCours: false, erreur: "Pas de réseau : itinéraire impossible à calculer." } });
    expect(detecter(enCours, echec)).toContainEqual(expect.objectContaining({ cle: "recalcul", niveau: "important", titre: "Recalcul impossible", detail: "Pas de réseau : itinéraire impossible à calculer." }));
  });
});

describe("déclencheurs : arrivée proche", () => {
  it("annonce une fois quand le reste passe sous 200 m, jamais pour un trajet qui démarre déjà près du but", () => {
    expect(detecter(etat({ distanceRestanteM: 230 }), etat({ distanceRestanteM: 190 }))).toEqual([expect.objectContaining({ cle: "arrivee-proche", detail: "À 190 m du but", unique: true })]);
    expect(cles(etat({ distanceRestanteM: 190 }), etat({ distanceRestanteM: 170 }))).toEqual([]);
    expect(cles(null, etat({ distanceRestanteM: 150 }))).toEqual([]);
    expect(cles(etat({ distanceRestanteM: null }), etat({ distanceRestanteM: 150 }))).toEqual([]);
  });

  it("ne dit plus rien une fois arrivé (l'écran d'arrivée prend le relais)", () => {
    expect(cles(etat(), etat({ statut: "arrive", manoeuvre: virage(10), distanceRestanteM: 5 }))).toEqual([]);
  });
});

describe("déclencheurs : GPS", () => {
  it("signale le signal perdu en urgence, puis retrouvé", () => {
    const perdu = etat({ erreurGps: "Signal GPS perdu." });
    expect(detecter(etat(), perdu)).toEqual([expect.objectContaining({ cle: "gps", niveau: "urgence", titre: "Signal GPS perdu" })]);
    expect(cles(perdu, perdu)).toEqual([]);
    expect(detecter(perdu, etat())).toEqual([expect.objectContaining({ cle: "gps", niveau: "info", titre: "Signal GPS retrouvé" })]);
  });

  it("ne dit rien pendant l'attente du premier relevé (l'écran d'attente l'affiche déjà)", () => {
    expect(cles(etat({ statut: "attente" }), etat({ statut: "attente", erreurGps: "Localisation refusée." }))).toEqual([]);
  });

  it("signale un GPS imprécis au-delà de 100 m, une fois, et le réarme au retour sous le seuil", () => {
    const flou = etat({ precisionM: 140 });
    expect(detecter(etat(), flou)).toEqual([expect.objectContaining({ cle: "gps-imprecis", niveau: "important", detail: expect.stringContaining("140 m") })]);
    expect(cles(flou, etat({ precisionM: 150 }))).toEqual([]);
    expect(cles(flou, etat({ precisionM: 30 }))).toEqual([]);
    expect(cles(etat({ precisionM: 30 }), flou)).toEqual(["gps-imprecis"]);
    expect(cles(etat({ precisionM: null }), etat({ precisionM: null }))).toEqual([]);
  });
});

describe("déclencheurs : chaleur", () => {
  const chaleur = (niveau: number) => ({ niveau, libelle: niveau === 4 ? "danger extrême" : "danger", temperatureC: 41.6 });
  it("signale une chaleur élevée (danger) en important et critique (danger extrême) en urgence", () => {
    expect(detecter(null, etat({ chaleur: chaleur(3) }))).toEqual([
      expect.objectContaining({ cle: "chaleur:elevee", niveau: "important", titre: "Chaleur élevée", detail: "42 °C à ta position, niveau danger. Bois et cherche de l'ombre.", unique: true }),
    ]);
    expect(detecter(etat(), etat({ chaleur: chaleur(4) }))).toEqual([expect.objectContaining({ cle: "chaleur:critique", niveau: "urgence", titre: "Chaleur critique" })]);
  });

  it("ne dit rien sans donnée ou sous le niveau danger", () => {
    expect(cles(null, etat({ chaleur: null }))).toEqual([]);
    expect(cles(null, etat({ chaleur: chaleur(2) }))).toEqual([]);
  });
});

describe("instantane", () => {
  function navigation(v: Record<string, unknown>, prochaine: unknown = null, precisionM: number | null = 9): Navigation {
    return {
      vue: { statut: "en-route", instruction: null, distanceRestanteM: 1200, erreurGps: null, ...v },
      prochaine,
      gps: { precisionM },
    } as unknown as Navigation;
  }
  const manoeuvre = (type: string, modificateur: string | null = "left") => ({ genre: "manoeuvre", texte: "Tourner", distanceM: 120, manoeuvre: { point: { lat: -24.7, lon: 15.3 }, type, modificateur, nom: "" } });

  it("résume la navigation : manœuvre à gestes, étape proche, étapes restantes, GPS", () => {
    const camp = { lat: -24.71, lon: 15.31, nom: "Camp 2" };
    const i = instantane(navigation({ instruction: manoeuvre("turn") }, { etape: camp, index: 0, distanceM: 150 }), { enCours: true, erreur: null }, [camp], null);
    expect(i).toMatchObject({
      statut: "en-route",
      manoeuvre: { cle: "-24.7,15.3,turn", texte: "Tourner", distanceM: 120 },
      etapeProche: { cle: "-24.71,15.31,Camp 2", nom: "Camp 2", distanceM: 150 },
      etapes: [{ cle: "-24.71,15.31,Camp 2", nom: "Camp 2" }],
      distanceRestanteM: 1200,
      recalcul: { enCours: true },
      precisionM: 9,
      chaleur: null,
    });
  });

  it.each([
    ["départ", manoeuvre("depart", null)],
    ["arrivée", manoeuvre("arrive", null)],
    ["continuer", manoeuvre("continue", "straight")],
    ["changement de nom", manoeuvre("new name", "straight")],
    ["tout droit", manoeuvre("turn", "straight")],
    ["cap sans manœuvre", { genre: "cap", texte: "Cap 245°", distanceM: 500, cap: 245 }],
  ])("n'annonce pas : %s", (_nom, instruction) => {
    expect(instantane(navigation({ instruction }), REPOS, [], null).manoeuvre).toBeNull();
  });
});
