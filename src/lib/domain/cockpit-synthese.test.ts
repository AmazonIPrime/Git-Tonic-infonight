import { describe, expect, it } from "vitest";
import type { Heure, Journee, MeteoRecue } from "./cockpit";
import {
  alertesActives,
  besoinEau,
  ecartAutreLieu,
  lienGpsTrajet,
  prochainesHeures,
  rendreVerdict,
  risqueDepuisConstantes,
  type EntreeVerdict,
} from "./cockpit-synthese";
import type { ConstantesDatees } from "./sante";
import type { AlerteRobot } from "./sante-robots";

const MAINTENANT = new Date("2026-12-04T08:00:00Z");
const ICI = { lat: -24.7, lon: 15.4 };
const h = (heure: string, temperature = 20, extra: Partial<Heure> = {}): Heure => ({ heure: `2026-12-04T${heure}`, temperature, vent: 5, code: 0, ...extra });

function meteo(previsions: Heure[], extra: Partial<MeteoRecue> = {}, actuel: Partial<Heure> = {}): MeteoRecue {
  return {
    position: ICI,
    recu: MAINTENANT.toISOString(),
    enDirect: true,
    releve: { actuel: { ...h("08:00"), ...actuel, humidite: 30 }, previsions },
    ...extra,
  };
}
const calme = [h("08:00"), h("09:00"), h("10:00")];

function verdict(e: Partial<EntreeVerdict>) {
  return rendreVerdict({ position: ICI, meteo: meteo(calme), maintenant: MAINTENANT, robots: [], risque: null, ...e });
}
const robot = (rouge: boolean): AlerteRobot => ({ id: 1, robot: "CH2019", signale: "2026-12-04T06:00:00Z", titre: "CH2019 : serpent, zone nord", gravite: "haute", rouge, ancienne: false });

describe("verdict du cockpit", () => {
  it("dit « tu peux partir » seulement avec une météo en direct, proche et calme", () => {
    expect(verdict({})).toEqual({ niveau: "partir", titre: "Tu peux partir", raison: "Aucun danger annoncé sur les 3 h de prévision." });
  });

  it("ne conclut rien sans position, sans météo, ou avec un relevé pris ailleurs", () => {
    expect(verdict({ position: null, meteo: null }).niveau).toBe("inconnu");
    expect(verdict({ meteo: null }).raison).toContain("injoignable");
    const loin = verdict({ meteo: meteo(calme, { position: { lat: -22.7, lon: 15.4 } }) });
    expect(loin.niveau).toBe("inconnu");
    expect(loin.raison).toContain("222 km");
  });

  it("ne conclut rien d'une prévision périmée ou absente", () => {
    const perimee = meteo([], { enDirect: false }, {});
    perimee.releve.actuelPerime = true;
    expect(verdict({ meteo: perimee })).toMatchObject({ niveau: "inconnu", raison: "Prévision périmée : aucun danger à venir ne peut être exclu." });
    expect(verdict({ meteo: meteo([]) }).raison).toContain("Aucune prévision reçue");
  });

  it("dit de s'abriter quand le danger est en cours", () => {
    expect(verdict({ meteo: meteo(calme, {}, { code: 95 }) })).toMatchObject({ niveau: "abri", raison: "Orage en cours : mets-toi à l'abri." });
    expect(verdict({ meteo: meteo([h("08:00", 41)], {}, { temperature: 41 }) }).raison).toContain("Chaleur de 40 °C ou plus en ce moment");
    expect(verdict({ meteo: meteo([h("08:00", 20, { vent: 60 })]) }).raison).toContain("Vent de 50 km/h");
  });

  it("l'heure en cours d'une prévision hors ligne compte comme le présent", () => {
    const horsLigne = meteo([h("08:00", 42), h("09:00")], { enDirect: false, recu: "2026-12-04T07:00:00Z" });
    horsLigne.releve.actuelPerime = false;
    expect(verdict({ meteo: horsLigne }).niveau).toBe("abri");
  });

  it("dit de ne pas partir quand le danger arrive dans les 2 h, de partir prudemment s'il est plus tard", () => {
    expect(verdict({ meteo: meteo([...calme, h("10:00", 41)]) })).toMatchObject({ niveau: "reporter", raison: "Chaleur de 40 °C ou plus annoncée à partir de 10:00." });
    expect(verdict({ meteo: meteo([...calme, h("11:00", 41)]) })).toMatchObject({
      niveau: "prudence",
      raison: "Chaleur de 40 °C ou plus annoncée à partir de 11:00 : rentre avant.",
    });
  });

  it("dit de ne pas partir si le risque de coup de chaleur est élevé d'après les constantes", () => {
    const risque = risqueDepuisConstantes(null, constantes({ symptomes: ["confusion"] }), MAINTENANT)!;
    expect(verdict({ risque })).toMatchObject({ niveau: "reporter", raison: "Risque de coup de chaleur critique d'après tes dernières constantes." });
  });

  it("annonce un danger qui ne dépend pas de la météo même sans position ni météo", () => {
    const risque = risqueDepuisConstantes(null, constantes({ symptomes: ["confusion"] }), MAINTENANT)!;
    expect(verdict({ position: null, meteo: null, risque }).niveau).toBe("reporter");
    expect(verdict({ meteo: null, robots: [robot(true)] })).toMatchObject({ niveau: "reporter", raison: "Alerte active : CH2019 : serpent, zone nord." });
    expect(verdict({ meteo: meteo(calme, { position: { lat: -22.7, lon: 15.4 } }), robots: [robot(true)] }).niveau).toBe("reporter");
    expect(verdict({ meteo: null, robots: [robot(false)] }).niveau).toBe("inconnu");
  });

  it("tient compte des alertes des robots", () => {
    expect(verdict({ robots: [robot(true)] })).toMatchObject({ niveau: "reporter", raison: "Alerte active : CH2019 : serpent, zone nord." });
    expect(verdict({ robots: [robot(false)] }).niveau).toBe("prudence");
    expect(verdict({ meteo: meteo([]), robots: [robot(true)] }).niveau).toBe("reporter");
  });

  it("signale la météo de secours et la mesure ancienne, sans feu vert", () => {
    const secours = verdict({ meteo: meteo(calme, { enDirect: false }) });
    expect(secours.niveau).toBe("prudence");
    expect(secours.raison).toContain("Météo de secours");
    const ancienne = meteo(calme);
    ancienne.releve.actuelPerime = true;
    expect(verdict({ meteo: ancienne }).raison).toContain("mesure actuelle est ancienne");
  });

  it("mesure l'écart avec le lieu du relevé", () => {
    expect(ecartAutreLieu(ICI, meteo(calme))).toBeNull();
    expect(ecartAutreLieu({ lat: -24.6, lon: 15.4 }, meteo(calme))).toBeGreaterThan(10);
  });
});

describe("prochaines heures", () => {
  it("trouve la première fenêtre fraîche et le pic", () => {
    const releve = meteo([h("08:00", 20), h("09:00", 25), h("10:00", 31), h("11:00", 39), h("12:00", 22)]).releve;
    expect(prochainesHeures(releve)).toEqual({
      fenetre: { debut: "08:00", fin: "09:00", ouverte: false },
      pic: { heure: "11:00", temperature: 39 },
      nombre: 5,
    });
  });

  it("signale une fenêtre qui court jusqu'à la fin de la prévision", () => {
    expect(prochainesHeures(meteo(calme).releve).fenetre).toEqual({ debut: "08:00", fin: "10:00", ouverte: true });
  });

  it("ne trouve aucune fenêtre quand toutes les heures sont chaudes", () => {
    const chaud = meteo([h("08:00", 30), h("09:00", 33)], {}, { temperature: 30 }).releve;
    expect(prochainesHeures(chaud)).toMatchObject({ fenetre: null, nombre: 2, pic: { temperature: 33 } });
  });

  it("n'a aucune donnée quand la prévision est périmée", () => {
    const perimee = meteo([]).releve;
    perimee.actuelPerime = true;
    expect(prochainesHeures(perimee)).toEqual({ fenetre: null, pic: null, nombre: 0 });
  });
});

const journee = (extra: Partial<Journee> = {}): Journee => ({
  date: "2026-12-04",
  lever: "2026-12-04T06:00",
  coucher: "2026-12-04T19:35",
  temperatureMax: 38,
  temperatureMin: 18,
  humiditeMin: 10,
  humiditeMax: 60,
  ventMax: 25,
  ...extra,
});
function constantes(extra: Partial<ConstantesDatees> = {}): ConstantesDatees {
  return { id: 1, saisie: "2026-12-04T06:00:00Z", frequenceCardiaque: 70, eauLitres: 3, symptomes: [], sourcePouls: "saisie", ...extra };
}

describe("eau et risque", () => {
  it("estime le besoin en eau avec la règle de la page Santé", () => {
    const besoin = besoinEau(journee());
    expect(besoin).toMatchObject({ litres: 5, temperatureMax: 38, humiditeMin: 10 });
    expect(besoin?.indice).toBeGreaterThanOrEqual(38);
  });

  it("n'estime rien sans extrêmes du jour", () => {
    expect(besoinEau(null)).toBeNull();
    expect(besoinEau(undefined)).toBeNull();
    expect(besoinEau(journee({ temperatureMax: null }))).toBeNull();
    expect(besoinEau(journee({ humiditeMin: null }))).toBeNull();
  });

  it("n'évalue le risque qu'avec des constantes récentes", () => {
    expect(risqueDepuisConstantes(journee(), undefined, MAINTENANT)).toBeNull();
    expect(risqueDepuisConstantes(journee(), constantes({ saisie: "2026-12-01T06:00:00Z" }), MAINTENANT)).toBeNull();
    expect(risqueDepuisConstantes(journee(), constantes(), MAINTENANT)).toMatchObject({ reporter: false });
  });

  it("n'utilise pas une journée incomplète pour le risque", () => {
    for (const trou of [{ temperatureMax: null }, { temperatureMin: null }, { humiditeMin: null }, { humiditeMax: null }, { ventMax: null }]) {
      const risque = risqueDepuisConstantes(journee(trou), constantes(), MAINTENANT);
      expect(risque?.manquantes.join(" ")).toContain("Météo du jour");
    }
    expect(risqueDepuisConstantes(null, constantes(), MAINTENANT)?.niveau).toBeNull();
  });
});

describe("alertes actives", () => {
  const entree = { meteo: null, messagesMeteo: [], robots: [], protocoles: [], maintenant: MAINTENANT };

  it("n'a rien à signaler sans alerte", () => {
    expect(alertesActives(entree)).toEqual([]);
  });

  it("donne à chaque alerte sa source et son heure, les dangers d'abord", () => {
    const protocoles = [{ id: 7, nom: "Filtre à eau", periodiciteJours: 1, creeLe: "2026-11-01T08:00:00Z", derniereExecution: "2026-11-30T08:00:00Z", dernierConforme: true }];
    const alertes = alertesActives({
      meteo: meteo(calme, { enDirect: false, recu: "2026-12-04T07:00:00Z" }),
      messagesMeteo: ["Orage annoncé (à partir de 11:00).", "Prévision périmée : aucun danger ne peut être exclu."],
      robots: [{ ...robot(false), id: 3, ancienne: true }, robot(true)],
      protocoles,
      maintenant: MAINTENANT,
    });
    expect(alertes.map((a) => [a.cle, a.niveau])).toEqual([
      ["meteo-Orage annoncé (à partir de 11:00).", "danger"],
      ["robot-1", "danger"],
      ["meteo-Prévision périmée : aucun danger ne peut être exclu.", "prudence"],
      ["robot-3", "prudence"],
      ["protocole-7", "prudence"],
    ]);
    expect(alertes[0]).toMatchObject({ source: "Météo de secours", quand: "reçue le 2026-12-04 07:00 UTC" });
    expect(alertes[1]).toMatchObject({ source: "Robot CH2019", quand: "signalée le 2026-12-04 06:00 UTC" });
    expect(alertes[3].detail).toBe("Ancienne, à vérifier.");
    expect(alertes[4]).toMatchObject({ source: "Protocoles", quand: "échéance le 2026-12-01", detail: expect.stringContaining("EN RETARD") });
  });

  it("nomme la source en direct, laisse de côté un protocole à jour et date un protocole à refaire", () => {
    const base = { periodiciteJours: null, creeLe: "2026-11-01T08:00:00Z" };
    const alertes = alertesActives({
      ...entree,
      meteo: meteo(calme),
      messagesMeteo: ["Vent de 50 km/h ou plus (à partir de 10:00)."],
      protocoles: [
        { ...base, id: 1, nom: "Ponctuel fait", derniereExecution: "2026-12-01T08:00:00Z", dernierConforme: true },
        { ...base, id: 2, nom: "À refaire", derniereExecution: "2026-12-02T08:00:00Z", dernierConforme: false },
      ],
    });
    expect(alertes.map((a) => a.source)).toEqual(["Météo (Open-Meteo)", "Protocoles"]);
    expect(alertes[1].quand).toBe("dernière exécution le 2026-12-02 08:00 UTC");
  });

  it("donne l'adresse du GPS d'un trajet", () => {
    expect(lienGpsTrajet(4)).toBe("/carte?trajet=4");
  });
});
