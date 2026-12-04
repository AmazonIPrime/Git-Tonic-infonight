import { describe, expect, it } from "vitest";
import {
  constantesValides,
  evaluerRisque,
  indiceChaleur,
  jourDuDepart,
  distanceKm,
  lireConditions,
  paliers,
  remarquesReleve,
  validerConstantes,
  type Constantes,
  type Jour,
} from "./sante";

const reponse = {
  utc_offset_seconds: 7200,
  daily: {
    time: ["2026-12-02", "2026-12-03"],
    temperature_2m_max: [30.2, 34.5],
    temperature_2m_min: [13.9, 16.8],
    relative_humidity_2m_min: [26, 15],
    relative_humidity_2m_max: [90, 59],
    wind_speed_10m_max: [26.5, 31],
  },
};
const jour = (temperatureMax: number, humiditeMin = 10): Jour => ({
  date: "2026-12-03",
  temperatureMax,
  temperatureMin: 15,
  humiditeMin,
  humiditeMax: 50,
  ventMax: 20,
});
const bien: Constantes = { frequenceCardiaque: 70, eauLitres: 4, symptomes: [] };

describe("santé : lecture des conditions", () => {
  it("traduit la réponse Open-Meteo", () => {
    const conditions = lireConditions(reponse);
    expect(conditions?.decalageSecondes).toBe(7200);
    expect(conditions?.jours[1]).toEqual({ date: "2026-12-03", temperatureMax: 34.5, temperatureMin: 16.8, humiditeMin: 15, humiditeMax: 59, ventMax: 31 });
  });

  it("refuse une réponse incomplète", () => {
    const sansVent = { ...reponse, daily: { ...reponse.daily, wind_speed_10m_max: [1, null] } };
    const dateInvalide = { ...reponse, daily: { ...reponse.daily, time: [1] } };
    for (const mauvaise of [null, {}, { daily: reponse.daily }, { ...reponse, daily: { time: [] } }, sansVent, dateInvalide]) {
      expect(lireConditions(mauvaise)).toBeNull();
    }
  });

  it("trouve le jour du départ à l'heure locale de la position", () => {
    const conditions = lireConditions(reponse)!;
    expect(jourDuDepart(conditions, new Date("2026-12-02T23:00:00Z"))?.date).toBe("2026-12-03");
    expect(jourDuDepart(conditions, new Date("2026-12-05T12:00:00Z"))).toBeNull();
  });
});

describe("santé : indice de chaleur", () => {
  it("compte les paliers atteints", () => {
    expect(paliers(31, [27, 32])).toBe(1);
    expect(paliers(32, [27, 32])).toBe(2);
  });

  it("garde la température par temps frais ou en air sec", () => {
    expect(indiceChaleur(20, 50)).toBe(20);
    expect(indiceChaleur(35, 5)).toBe(35);
  });

  it("suit l'algorithme NOAA complet avec ses corrections", () => {
    expect(indiceChaleur(26.9, 95)).toBeCloseTo(31.7, 1);
    expect(indiceChaleur(26.9, 80)).toBeCloseTo(29.5, 1);
    expect(indiceChaleur(35, 60)).toBeCloseTo(45.1, 0);
  });
});

describe("santé : saisie des constantes", () => {
  it("accepte une saisie réaliste", () => {
    expect(validerConstantes({ frequenceCardiaque: "88", eauLitres: "2.5", symptomes: ["crampes", "nausee"] })).toEqual({
      frequenceCardiaque: 88,
      eauLitres: 2.5,
      symptomes: ["nausee", "crampes"],
      sourcePouls: "saisie",
    });
  });

  it("garde la source du pouls : mesuré par la caméra ou saisi", () => {
    const saisie = { frequenceCardiaque: "72", eauLitres: "3", symptomes: [] };
    expect(validerConstantes({ ...saisie, sourcePouls: "camera" })?.sourcePouls).toBe("camera");
    expect(validerConstantes({ ...saisie, sourcePouls: "saisie" })?.sourcePouls).toBe("saisie");
    expect(validerConstantes({ ...saisie, sourcePouls: "montre" })).toBeNull();
  });

  it("refuse les valeurs absentes, hors bornes ou inconnues", () => {
    const valide = { frequenceCardiaque: "88", eauLitres: "2", symptomes: [] };
    for (const mauvaise of [
      { ...valide, frequenceCardiaque: "" },
      { ...valide, frequenceCardiaque: "250" },
      { ...valide, frequenceCardiaque: "80.5" },
      { ...valide, eauLitres: "-1" },
      { ...valide, eauLitres: null },
      { ...valide, eauLitres: "abc" },
      { ...valide, symptomes: ["fievre"] },
    ]) {
      expect(validerConstantes(mauvaise)).toBeNull();
    }
  });

  it("ne garde que des constantes de moins de 12 h", () => {
    const saisie = { ...bien, id: 1, saisie: "2026-12-03T08:00:00.000Z" };
    expect(constantesValides(saisie, new Date("2026-12-03T19:00:00Z"))).toBe(saisie);
    expect(constantesValides(saisie, new Date("2026-12-03T21:00:00Z"))).toBeNull();
    expect(constantesValides(saisie, new Date("2026-12-03T07:00:00Z"))).toBeNull();
    expect(constantesValides(undefined, new Date())).toBeNull();
  });
});

describe("santé : risque de coup de chaleur", () => {
  it("reste faible par temps doux et en bonne forme", () => {
    const risque = evaluerRisque(jour(25), bien);
    expect(risque).toMatchObject({ niveau: "faible", points: 0, reporter: false, manquantes: [] });
    expect(risque.facteurs.map((f) => f.nom)).toEqual(["Indice de chaleur du jour", "Fréquence cardiaque", "Hydratation sur 24 h", "Symptômes"]);
  });

  it("devient modéré avec la seule chaleur forte", () => {
    const risque = evaluerRisque(jour(35), { ...bien, eauLitres: 5 });
    expect(risque).toMatchObject({ niveau: "modéré", points: 2, reporter: false });
  });

  it("demande de reporter le départ quand le risque est élevé", () => {
    const risque = evaluerRisque(jour(42), { frequenceCardiaque: 105, eauLitres: 5, symptomes: ["maux_de_tete"] });
    expect(risque).toMatchObject({ niveau: "élevé", points: 5, reporter: true });
    expect(risque.recommandation).toMatch(/^Reporter le départ/);
  });

  it("passe en critique avec la déshydratation et le pouls rapide", () => {
    const risque = evaluerRisque(jour(42), { frequenceCardiaque: 125, eauLitres: 1, symptomes: [] });
    expect(risque).toMatchObject({ niveau: "critique", points: 7, reporter: true });
    expect(risque.facteurs[2].valeur).toBe("1 L pour 6 L nécessaires (17 %)");
  });

  it("passe en critique d'office en cas de confusion, même sans météo", () => {
    expect(evaluerRisque(jour(20), { ...bien, symptomes: ["confusion"] })).toMatchObject({ niveau: "critique", points: 1 });
    expect(evaluerRisque(null, { ...bien, symptomes: ["confusion"] })).toMatchObject({ niveau: "critique", reporter: true });
  });

  it("ne dit jamais « départ possible » avec un indice de chaleur de danger", () => {
    const risque = evaluerRisque(jour(41.5), { ...bien, eauLitres: 6 });
    expect(risque).toMatchObject({ niveau: "élevé", points: 3, reporter: true });
    expect(evaluerRisque(jour(41.5), null)).toMatchObject({ niveau: "élevé", reporter: true });
  });

  it("n'évalue pas le risque sans données, sans recommandation de départ", () => {
    const risque = evaluerRisque(null, null);
    expect(risque).toMatchObject({ niveau: null, reporter: false, recommandation: null, facteurs: [] });
    expect(risque.titre).toBe("Risque non évaluable : météo indisponible, saisis tes constantes");
    expect(risque.manquantes).toEqual([expect.stringMatching(/Météo/), expect.stringMatching(/Constantes/)]);
    expect(evaluerRisque(jour(25), null).titre).toBe("Risque non évaluable : saisis tes constantes");
  });

  it("garde les facteurs connus et ajoute les remarques aux données manquantes", () => {
    const sansMeteo = evaluerRisque(null, { ...bien, eauLitres: 2 }, ["Météo d'un relevé antérieur."]);
    expect(sansMeteo).toMatchObject({ niveau: null, titre: "Risque non évaluable : météo indisponible" });
    expect(sansMeteo.facteurs[1]).toMatchObject({ valeur: "2 L pour 2.5 L nécessaires (80 %)", points: 0 });
    expect(sansMeteo.manquantes[1]).toBe("Météo d'un relevé antérieur.");
  });
});

describe("santé : relevé hors ligne", () => {
  const camp = { lat: -24.71, lon: 15.43 };
  const releve = { position: camp, positionDemandee: camp, recu: "2026-12-03T10:00:00.000Z", enDirect: false };
  const midi = new Date("2026-12-03T12:00:00Z");

  it("mesure les distances courtes", () => {
    expect(distanceKm(camp, { lat: -24.71, lon: 15.43 })).toBe(0);
    expect(distanceKm(camp, { lat: -24.62, lon: 15.43 })).toBeCloseTo(10, 0);
  });

  it("ne dit rien d'un relevé en direct ou récent au même endroit", () => {
    expect(remarquesReleve({ ...releve, enDirect: true, positionDemandee: null }, midi)).toEqual([]);
    expect(remarquesReleve(releve, midi)).toEqual([]);
    expect(remarquesReleve({ ...releve, positionDemandee: null }, midi)).toEqual([]);
  });

  it("signale un relevé ancien ou pris ailleurs", () => {
    const attendu = ["Météo d'un relevé antérieur (2026-12-03 10:00 UTC, position -24.71, 15.43)."];
    expect(remarquesReleve(releve, new Date("2026-12-03T17:00:00Z"))).toEqual(attendu);
    expect(remarquesReleve({ ...releve, positionDemandee: { lat: -22.6, lon: 14.5 } }, midi)).toEqual(attendu);
  });
});
