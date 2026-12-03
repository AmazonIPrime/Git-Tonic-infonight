import { describe, expect, it } from "vitest";
import {
  DELAI_MAX_MS,
  DELAI_MIN_MS,
  DELAI_REESSAI_MOUVEMENT_MS,
  DELAI_REPONSE_MIN,
  INACTIVITE_MAX_MINUTES,
  RELANCE_INACTIVITE_MIN,
  ECART_MIN_GESTES_MS,
  ECART_RELEVES_MOUVEMENT_MS,
  INTENSITE_MAX,
  RAPPEL_ALERTE_MS,
  absenceADeclarer,
  classerVigilance,
  delaiAleatoire,
  envoiMouvementPossible,
  evaluerEtat,
  evaluerRelance,
  formaterHorodatage,
  intensiteMouvement,
  mediane,
  memeGeste,
  mouvementAEnregistrer,
  passeEnAlerte,
  planifierSonnerie,
  prochainEnvoiMouvement,
  relanceSansReponseEnCours,
  signeLocalPrisEnCompte,
  validerIntensite,
  validerTest,
  type TestEnregistre,
} from "./qg";

const maintenant = new Date("2026-12-03T22:00:00Z");
const ilYa = (minutes: number) => new Date(maintenant.getTime() - minutes * 60_000).toISOString();
const test = (minutes: number, niveau: TestEnregistre["niveau"]): TestEnregistre => ({
  date: ilYa(minutes),
  tempsMedianMs: 300,
  fauxDeparts: 0,
  niveau,
});

describe("test de vigilance", () => {
  it("tire un délai entre les bornes", () => {
    expect(delaiAleatoire(0)).toBe(DELAI_MIN_MS);
    expect(delaiAleatoire(2 ** 32 - 1)).toBe(DELAI_MAX_MS - 1);
  });

  it("calcule la médiane sans modifier la liste", () => {
    const valeurs = [500, 200, 300];
    expect(mediane(valeurs)).toBe(300);
    expect(valeurs).toEqual([500, 200, 300]);
    expect(mediane([400, 200, 300, 100])).toBe(250);
  });

  it("classe la vigilance selon le temps médian", () => {
    expect(classerVigilance(450, 0)).toBe("bonne");
    expect(classerVigilance(451, 0)).toBe("moyenne");
    expect(classerVigilance(600, 0)).toBe("moyenne");
    expect(classerVigilance(601, 0)).toBe("degradee");
  });

  it("fait perdre un niveau par faux départ", () => {
    expect(classerVigilance(300, 1)).toBe("moyenne");
    expect(classerVigilance(500, 1)).toBe("degradee");
    expect(classerVigilance(700, 1)).toBe("degradee");
    expect(classerVigilance(200, 2)).toBe("degradee");
  });

  it("valide les mesures et calcule le résultat", () => {
    expect(validerTest([310.4, 280, 900], 0)).toEqual({ tempsMedianMs: 310, fauxDeparts: 0, niveau: "bonne" });
    expect(validerTest([500, 520], 1)).toEqual({ tempsMedianMs: 510, fauxDeparts: 1, niveau: "degradee" });
  });

  it("refuse des mesures incohérentes", () => {
    for (const [temps, faux] of [
      ["300", 0],
      [[], 0],
      [Array(11).fill(300), 0],
      [[300, "x"], 0],
      [[0], 0],
      [[Number.NaN], 0],
      [[70_000], 0],
      [[300], "0"],
      [[300], 1.5],
      [[300], -1],
      [[300], 51],
    ]) {
      expect(validerTest(temps, faux)).toBeNull();
    }
  });
});

describe("passage en alerte", () => {
  it("se déclenche à l'entrée en ALERTE, depuis OK ou À SURVEILLER", () => {
    expect(passeEnAlerte("ok", "alerte")).toBe(true);
    expect(passeEnAlerte("surveiller", "alerte")).toBe(true);
  });

  it("ne se répète pas tant que l'alerte dure, ni à l'ouverture de la page", () => {
    expect(passeEnAlerte("alerte", "alerte")).toBe(false);
    expect(passeEnAlerte(null, "alerte")).toBe(false);
  });

  it("ne se déclenche ni en sortie d'alerte ni sans alerte", () => {
    expect(passeEnAlerte("alerte", "ok")).toBe(false);
    expect(passeEnAlerte("ok", "surveiller")).toBe(false);
    expect(passeEnAlerte(null, "ok")).toBe(false);
  });
});

describe("sonnerie du QG", () => {
  const silence = { immediate: false, rappelMs: null };

  it("sonne tout de suite à l'entrée en ALERTE, puis à chaque rappel", () => {
    expect(planifierSonnerie("ok", "alerte", false)).toEqual({ immediate: true, rappelMs: RAPPEL_ALERTE_MS });
  });

  it("continue les rappels d'une alerte qui dure, ou déjà en cours à l'ouverture, sans sonner tout de suite", () => {
    expect(planifierSonnerie("alerte", "alerte", false)).toEqual({ immediate: false, rappelMs: RAPPEL_ALERTE_MS });
    expect(planifierSonnerie(null, "alerte", false)).toEqual({ immediate: false, rappelMs: RAPPEL_ALERTE_MS });
  });

  it("se tait quand l'alerte est vue ou terminée", () => {
    expect(planifierSonnerie("ok", "alerte", true)).toEqual(silence);
    expect(planifierSonnerie("alerte", "ok", false)).toEqual(silence);
    expect(planifierSonnerie(null, "surveiller", false)).toEqual(silence);
  });
});

describe("gestes du test de vigilance", () => {
  it("compte une seule fois un toucher et une touche clavier arrivés ensemble", () => {
    expect(memeGeste(1000, 1000)).toBe(true);
    expect(memeGeste(1000, 1000 + ECART_MIN_GESTES_MS - 1)).toBe(true);
    expect(memeGeste(1000, 1000 + ECART_MIN_GESTES_MS)).toBe(false);
    expect(memeGeste(Number.NEGATIVE_INFINITY, 0)).toBe(false);
  });
});

describe("affichage", () => {
  it("donne l'heure seule en HH:MM, dans le fuseau du téléphone par défaut", () => {
    expect(formaterHorodatage(new Date(2026, 11, 3, 7, 5), { jour: false })).toBe("07:05");
    expect(formaterHorodatage(new Date(2026, 11, 3, 7, 5))).toBe("03/12 à 07:05");
  });

  it("donne le jour et l'heure dans le fuseau demandé", () => {
    const date = "2026-12-03T23:30:00.000Z";
    expect(formaterHorodatage(date, { fuseau: "UTC" })).toBe("03/12 à 23:30");
    expect(formaterHorodatage(date, { fuseau: "Africa/Windhoek" })).toBe("04/12 à 01:30");
    expect(formaterHorodatage(date, { fuseau: "America/Montreal", jour: false })).toBe("18:30");
  });

  it("écrit minuit 00:00 et non 24:00", () => {
    expect(formaterHorodatage("2026-12-03T00:05:00.000Z", { fuseau: "UTC" })).toBe("03/12 à 00:05");
  });
});

describe("mouvement", () => {
  it("mesure l'intensité d'un relevé du capteur", () => {
    expect(intensiteMouvement({ x: 3, y: 4, z: 0 })).toBe(5);
    expect(intensiteMouvement({ x: 0.111, y: 0, z: 0 })).toBeCloseTo(0.11, 5);
    expect(intensiteMouvement({ x: 1, y: null, z: 1 })).toBeNull();
    expect(intensiteMouvement({ x: 1, y: 1, z: null })).toBeNull();
    expect(intensiteMouvement({ x: null, y: 1, z: 1 })).toBeNull();
    expect(intensiteMouvement(null)).toBeNull();
  });

  it("retire la gravité quand seule l'accélération totale est fournie", () => {
    expect(intensiteMouvement(null, { x: 0, y: 0, z: 9.81 })).toBe(0);
    expect(intensiteMouvement({ x: null, y: null, z: null }, { x: 0, y: 0, z: 13.81 })).toBe(4);
    expect(intensiteMouvement({ x: 3, y: 4, z: 0 }, { x: 0, y: 0, z: 20 })).toBe(5);
    expect(intensiteMouvement(undefined, { x: 0, y: null, z: 9 })).toBeNull();
  });

  it("attend un intervalle après un envoi réussi, et moins après un échec", () => {
    expect(prochainEnvoiMouvement(1000, true)).toBe(1000 + ECART_RELEVES_MOUVEMENT_MS);
    expect(prochainEnvoiMouvement(1000, false)).toBe(1000 + DELAI_REESSAI_MOUVEMENT_MS);
    expect(envoiMouvementPossible(2, 5000, 4999)).toBe(false);
    expect(envoiMouvementPossible(2, 5000, 5000)).toBe(true);
    expect(envoiMouvementPossible(1, 0, 5000)).toBe(false);
  });

  it("n'enregistre qu'un mouvement net, pas plus d'une fois par intervalle", () => {
    expect(mouvementAEnregistrer(1, null, 0)).toBe(false);
    expect(mouvementAEnregistrer(2, null, 0)).toBe(true);
    expect(mouvementAEnregistrer(2, 1000, 1000 + ECART_RELEVES_MOUVEMENT_MS - 1)).toBe(false);
    expect(mouvementAEnregistrer(2, 1000, 1000 + ECART_RELEVES_MOUVEMENT_MS)).toBe(true);
  });

  it("valide l'intensité envoyée", () => {
    expect(validerIntensite(2.5)).toBe(2.5);
    for (const mauvaise of ["2", 1, Number.NaN]) expect(validerIntensite(mauvaise)).toBeNull();
  });

  it("plafonne une chute violente au lieu de la rejeter", () => {
    expect(validerIntensite(500)).toBe(INTENSITE_MAX);
    expect(validerIntensite(Number.POSITIVE_INFINITY)).toBe(INTENSITE_MAX);
  });
});

describe("état de l'explorateur pour le QG", () => {
  it("demande un premier signe de vie quand rien n'est enregistré", () => {
    expect(evaluerEtat([], [], maintenant)).toEqual({
      statut: "surveiller",
      dernierSigne: null,
      minutesDepuis: null,
      alertes: ["Aucun signe de vie enregistré pour l'instant."],
    });
  });

  it("est OK avec un signe de vie récent et une bonne vigilance", () => {
    const etat = evaluerEtat([test(20, "bonne")], [{ type: "checkin", date: ilYa(5) }, { type: "mouvement", date: ilYa(12) }], maintenant);
    expect(etat).toEqual({ statut: "ok", dernierSigne: { type: "checkin", date: ilYa(5) }, minutesDepuis: 5, alertes: [] });
  });

  it("retient le test comme dernier signe de vie s'il est le plus récent", () => {
    const etat = evaluerEtat([test(40, "bonne"), test(2, "moyenne")], [{ type: "checkin", date: ilYa(10) }], maintenant);
    expect(etat.dernierSigne).toEqual({ type: "test", date: ilYa(2) });
    expect(etat.statut).toBe("surveiller");
    expect(etat.alertes).toEqual(["Dernier test : vigilance moyenne."]);
  });

  it("alerte en cas d'inactivité et de vigilance dégradée", () => {
    const etat = evaluerEtat([test(45, "degradee")], [], maintenant);
    expect(etat.statut).toBe("alerte");
    expect(etat.alertes).toEqual(["Aucun signe de vie depuis 45 min.", "Dernier test : vigilance dégradée."]);
  });

  it("n'alerte plus sur un test dégradé trop ancien, demande de le refaire", () => {
    const recent = { type: "checkin" as const, date: ilYa(1) };
    expect(evaluerEtat([test(120, "degradee")], [recent], maintenant).statut).toBe("alerte");
    expect(evaluerEtat([test(150, "degradee")], [recent], maintenant)).toMatchObject({
      statut: "surveiller",
      alertes: ["Dernier test ancien (dégradé il y a 150 min) : refais le test."],
    });
  });

  it("alerte pile au seuil d'inactivité et ignore une horloge en avance", () => {
    expect(evaluerEtat([], [{ type: "checkin", date: ilYa(30) }], maintenant).statut).toBe("alerte");
    expect(evaluerEtat([], [{ type: "checkin", date: ilYa(-3) }], maintenant).minutesDepuis).toBe(0);
  });
});

describe("relance sans réponse vue du QG", () => {
  const relance = (minutes: number) => ({ type: "relance_sans_reponse" as const, date: ilYa(minutes) });
  const checkin = (minutes: number) => ({ type: "checkin" as const, date: ilYa(minutes) });

  it("passe en ALERTE tout de suite, bien avant le seuil d'inactivité", () => {
    const etat = evaluerEtat([test(25, "bonne")], [relance(0), checkin(25)], maintenant);
    expect(etat).toEqual({
      statut: "alerte",
      dernierSigne: { type: "checkin", date: ilYa(25) },
      minutesDepuis: 25,
      alertes: ["L'explorateur ne répond pas à la relance « Tout va bien ? » (signalé il y a 0 min)."],
    });
    expect(etat.minutesDepuis).toBeLessThan(INACTIVITE_MAX_MINUTES);
  });

  it("ne compte jamais la relance comme un signe de vie", () => {
    expect(evaluerEtat([], [relance(3)], maintenant)).toMatchObject({
      statut: "alerte",
      dernierSigne: null,
      alertes: ["L'explorateur ne répond pas à la relance « Tout va bien ? » (signalé il y a 3 min).", "Aucun signe de vie enregistré pour l'instant."],
    });
  });

  it("repasse à OK dès qu'un check-in, un mouvement ou un test suit la relance", () => {
    expect(evaluerEtat([], [checkin(1), relance(2)], maintenant)).toMatchObject({ statut: "ok", alertes: [] });
    expect(evaluerEtat([test(1, "bonne")], [relance(2)], maintenant).statut).toBe("ok");
    expect(evaluerEtat([], [{ type: "mouvement", date: ilYa(1) }, relance(2)], maintenant).statut).toBe("ok");
  });

  it("retient la dernière relance restée sans réponse", () => {
    expect(relanceSansReponseEnCours([], [])).toBeNull();
    expect(relanceSansReponseEnCours([], [relance(40), checkin(30), relance(5)])).toEqual(relance(5));
    expect(relanceSansReponseEnCours([test(4, "bonne")], [relance(5)])).toBeNull();
    expect(relanceSansReponseEnCours([], [relance(5), checkin(5)])).toBeNull();
  });
});

describe("relance « Tout va bien ? » sur le téléphone", () => {
  const minute = 60_000;
  const signe = Date.parse("2026-12-03T21:00:00Z");
  const relanceMs = signe + RELANCE_INACTIVITE_MIN * minute;
  const limiteReponseMs = relanceMs + DELAI_REPONSE_MIN * minute;

  it("relance avant le seuil d'alerte du QG", () => {
    expect(RELANCE_INACTIVITE_MIN + DELAI_REPONSE_MIN).toBeLessThan(INACTIVITE_MAX_MINUTES);
  });

  it("reste calme avant le délai d'inactivité, même si l'horloge recule", () => {
    expect(evaluerRelance(signe, relanceMs - 1)).toEqual({ phase: "calme", relanceMs, limiteReponseMs, depuisMs: 0 });
    expect(evaluerRelance(signe, signe - 5 * minute).phase).toBe("calme");
  });

  it("relance pile au délai et dit depuis quand", () => {
    expect(evaluerRelance(signe, relanceMs).phase).toBe("relance");
    expect(evaluerRelance(signe, relanceMs + 90_000)).toEqual({ phase: "relance", relanceMs, limiteReponseMs, depuisMs: 90_000 });
  });

  it("déclare l'absence de réponse une seule fois, au délai de réponse", () => {
    expect(absenceADeclarer(evaluerRelance(signe, limiteReponseMs - 1), false)).toBe(false);
    const sansReponse = evaluerRelance(signe, limiteReponseMs);
    expect(sansReponse.phase).toBe("sans_reponse");
    expect(absenceADeclarer(sansReponse, false)).toBe(true);
    expect(absenceADeclarer(sansReponse, true)).toBe(false);
  });

  it("recalcule depuis les horodatages après une longue mise en veille", () => {
    expect(evaluerRelance(signe, signe + 3 * 60 * minute)).toMatchObject({ phase: "sans_reponse", depuisMs: (3 * 60 - RELANCE_INACTIVITE_MIN) * minute });
  });

  it("ne laisse plus un mouvement ou un toucher répondre une fois la relance affichée", () => {
    expect(signeLocalPrisEnCompte(signe, relanceMs - 1)).toBe(true);
    expect(signeLocalPrisEnCompte(signe, relanceMs)).toBe(false);
  });
});
