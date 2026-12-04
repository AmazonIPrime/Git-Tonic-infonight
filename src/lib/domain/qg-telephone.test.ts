import { describe, expect, it } from "vitest";
import { formaterHorodatage } from "./qg";
import { BORNES_ENVOI, CADENCE_BATTEMENT, type BattementEntrant, type EvenementEntrant } from "./qg-contrat";
import {
  FILE_MAX,
  PAUSE_MAX_HEURES,
  ajouterAFile,
  corpsDuPaquet,
  finDePause,
  paquetSuivant,
  pauseEnCours,
  raisonBattement,
  retirerTraites,
  textePastille,
  type ElementFile,
  type EtatPastille,
  type ResumeTelephone,
} from "./qg-telephone";

const T0 = Date.parse("2026-12-04T02:00:00.000Z");
const MINUTE = 60_000;
const ICI = { lat: 23.5, lon: 15.2, precisionM: 12, mesureeLe: "2026-12-04T02:00:00.000Z" };
/** À environ 220 m au nord. */
const PLUS_LOIN = { ...ICI, lat: 23.502 };
/** À environ 50 m. */
const TOUT_PRES = { ...ICI, lat: 23.5004 };

function resume(partiel: Partial<ResumeTelephone> = {}): ResumeTelephone {
  return { position: ICI, batterie: { niveau: 0.6, enCharge: false }, mouvement: false, ...partiel };
}

function battement(id: string, partiel: Partial<BattementEntrant> = {}): ElementFile {
  return {
    route: "battement",
    donnee: { id, mesureLe: "2026-12-04T02:00:00.000Z", raison: "periodique", position: null, batterie: null, activite: null, ...partiel },
  };
}

function evenement(id: string, partiel: Partial<EvenementEntrant> = {}): ElementFile {
  return { route: "evenement", donnee: { id, type: "checkin", date: "2026-12-04T02:00:00.000Z", position: null, ...partiel } };
}

const ids = (file: readonly ElementFile[]) => file.map((e) => e.donnee.id);

describe("raison d'envoyer un battement", () => {
  it("part au démarrage, sans battement précédent", () => {
    expect(raisonBattement(null, resume(), null, T0)).toBe("demarrage");
    expect(raisonBattement(resume(), resume(), null, T0)).toBe("demarrage");
  });

  it("part à chaque intervalle, même sans changement", () => {
    expect(raisonBattement(resume(), resume(), T0, T0 + CADENCE_BATTEMENT.intervalleMs - 1)).toBeNull();
    expect(raisonBattement(resume(), resume(), T0, T0 + CADENCE_BATTEMENT.intervalleMs)).toBe("periodique");
  });

  it("part tout de suite après un déplacement notable, pas pour quelques mètres", () => {
    expect(raisonBattement(resume(), resume({ position: PLUS_LOIN }), T0, T0 + MINUTE)).toBe("position");
    expect(raisonBattement(resume(), resume({ position: TOUT_PRES }), T0, T0 + MINUTE)).toBeNull();
    expect(raisonBattement(resume({ position: null }), resume(), T0, T0 + MINUTE)).toBe("position");
    expect(raisonBattement(resume(), resume({ position: null }), T0, T0 + MINUTE)).toBeNull();
  });

  it("part quand la batterie change nettement, passe sous le seuil faible ou change de charge", () => {
    const avec = (niveau: number, enCharge: boolean | null = false) => resume({ batterie: { niveau, enCharge } });
    expect(raisonBattement(avec(0.6), avec(0.55), T0, T0 + MINUTE)).toBe("batterie");
    expect(raisonBattement(avec(0.6), avec(0.58), T0, T0 + MINUTE)).toBeNull();
    expect(raisonBattement(avec(0.22), avec(0.2), T0, T0 + MINUTE)).toBe("batterie");
    expect(raisonBattement(avec(0.6), avec(0.6, true), T0, T0 + MINUTE)).toBe("batterie");
    expect(raisonBattement(resume({ batterie: null }), avec(0.6), T0, T0 + MINUTE)).toBe("batterie");
    expect(raisonBattement(avec(0.6), resume({ batterie: null }), T0, T0 + MINUTE)).toBeNull();
  });

  it("part au passage de l'immobilité au mouvement, pas quand le mouvement continue", () => {
    expect(raisonBattement(resume(), resume({ mouvement: true }), T0, T0 + MINUTE)).toBe("mouvement");
    expect(raisonBattement(resume({ mouvement: true }), resume({ mouvement: true }), T0, T0 + MINUTE)).toBeNull();
    expect(raisonBattement(resume({ mouvement: true }), resume(), T0, T0 + MINUTE)).toBeNull();
  });
});

describe("file d'envoi hors ligne", () => {
  it("garde l'ordre d'arrivée et ne double pas un id", () => {
    let file = ajouterAFile([], battement("b-000001"));
    file = ajouterAFile(file, evenement("e-000001"));
    file = ajouterAFile(file, battement("b-000001"));
    expect(ids(file)).toEqual(["b-000001", "e-000001"]);
  });

  it("au plafond, jette les plus vieux battements et jamais un événement", () => {
    let file: ElementFile[] = [evenement("e-000001"), battement("b-000001"), battement("b-000002")];
    file = ajouterAFile(file, evenement("e-000002"), 3);
    expect(ids(file)).toEqual(["e-000001", "b-000002", "e-000002"]);
    file = ajouterAFile(file, evenement("e-000003"), 3);
    expect(ids(file)).toEqual(["e-000001", "e-000002", "e-000003"]);
    file = ajouterAFile(file, evenement("e-000004"), 3);
    expect(ids(file)).toEqual(["e-000001", "e-000002", "e-000003", "e-000004"]);
    expect(FILE_MAX).toBe(300);
  });

  it("envoie les événements d'abord, puis les battements, par paquets bornés", () => {
    expect(paquetSuivant([])).toBeNull();
    const battements = Array.from({ length: BORNES_ENVOI.battementsParRequete + 5 }, (_, i) => battement(`b-${String(i).padStart(6, "0")}`));
    const file = [...battements, evenement("e-000001")];
    expect(paquetSuivant(file)).toEqual({ route: "evenement", ids: ["e-000001"] });
    const paquet = paquetSuivant(battements);
    expect(paquet?.route).toBe("battement");
    expect(paquet?.ids).toHaveLength(BORNES_ENVOI.battementsParRequete);
    const evenements = Array.from({ length: 25 }, (_, i) => evenement(`e-${String(i).padStart(6, "0")}`));
    expect(paquetSuivant(evenements)?.ids).toHaveLength(BORNES_ENVOI.evenementsParRequete);
  });

  it("coupe un paquet avant la taille maximale du corps, mais envoie un élément seul même trop gros", () => {
    const gros = (id: string) => evenement(id, { cible: "x".repeat(BORNES_ENVOI.corpsMaxOctets / 2) });
    const file = [gros("e-000001"), gros("e-000002")];
    expect(paquetSuivant(file)?.ids).toEqual(["e-000001"]);
    const enorme = evenement("e-000009", { cible: "x".repeat(BORNES_ENVOI.corpsMaxOctets + 1) });
    expect(paquetSuivant([enorme])?.ids).toEqual(["e-000009"]);
  });

  it("construit le corps attendu par la route", () => {
    const file = [battement("b-000001"), evenement("e-000001"), battement("b-000002")];
    expect(corpsDuPaquet(file, { route: "battement", ids: ["b-000002"] })).toEqual({ battements: [file[2].donnee] });
    expect(corpsDuPaquet(file, { route: "evenement", ids: ["e-000001", "b-000001"] })).toEqual({ evenements: [file[1].donnee] });
  });

  it("retire ce que le serveur a accepté ou refusé, garde le reste", () => {
    const file = [battement("b-000001"), evenement("e-000001"), battement("b-000002")];
    expect(ids(retirerTraites(file, { acceptes: ["b-000001"], refuses: ["e-000001"] }))).toEqual(["b-000002"]);
    expect(retirerTraites(file, { acceptes: [], refuses: [] })).toEqual(file);
  });
});

describe("pause « Je suis au camp »", () => {
  it("est en cours jusqu'à sa fin seulement", () => {
    const pause = { jusqua: new Date(T0 + 60 * MINUTE).toISOString() };
    expect(pauseEnCours(pause, T0)).toBe(true);
    expect(pauseEnCours(pause, T0 + 60 * MINUTE)).toBe(false);
    expect(pauseEnCours(null, T0)).toBe(false);
  });

  it("finit au bout de la durée choisie, 12 h au plus", () => {
    expect(finDePause(T0, 2)).toBe("2026-12-04T04:00:00.000Z");
    expect(finDePause(T0, 30)).toBe(new Date(T0 + PAUSE_MAX_HEURES * 60 * MINUTE).toISOString());
    expect(finDePause(T0, 0)).toBe("2026-12-04T02:01:00.000Z");
  });
});

describe("pastille d'état", () => {
  const base: EtatPastille = { active: true, pauseJusqua: null, enAttente: 0, echec: false, dernierEnvoiMs: T0, maintenantMs: T0 };

  it("dit quand la télé-assistance est inactive", () => {
    expect(textePastille({ ...base, active: false })).toBe("Télé-assistance inactive");
  });

  it("dit la pause en cours, puis l'oublie une fois finie", () => {
    const jusqua = "2026-12-04T06:00:00.000Z";
    expect(textePastille({ ...base, pauseJusqua: jusqua })).toBe(
      `Télé-assistance en pause jusqu'à ${formaterHorodatage(jusqua, { jour: false })}`,
    );
    expect(textePastille({ ...base, pauseJusqua: jusqua, maintenantMs: Date.parse(jusqua) })).toBe(
      `QG informé le ${formaterHorodatage(new Date(T0))}`,
    );
  });

  it("dit les envois en attente quand le réseau manque", () => {
    expect(textePastille({ ...base, enAttente: 3, echec: true })).toBe("Hors ligne, 3 envois en attente");
    expect(textePastille({ ...base, enAttente: 1, echec: true })).toBe("Hors ligne, 1 envoi en attente");
    expect(textePastille({ ...base, enAttente: 3, echec: false })).toBe("QG informé à l'instant");
  });

  it("dit depuis quand le QG est informé", () => {
    expect(textePastille({ ...base, dernierEnvoiMs: null })).toBe("Connexion au QG…");
    expect(textePastille({ ...base, maintenantMs: T0 + 2 * MINUTE + 5000 })).toBe("QG informé il y a 2 min");
    expect(textePastille({ ...base, maintenantMs: T0 - MINUTE })).toBe("QG informé à l'instant");
  });
});
