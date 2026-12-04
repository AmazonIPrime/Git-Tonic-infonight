// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fermerDb, getDb } from "@/lib/db/connexion";
import { INTENSITE_MAX } from "@/lib/domain/qg";
import type { BattementEntrant, EvenementEntrant, TypeEvenement } from "@/lib/domain/qg-contrat";
import {
  acquitter,
  cloreEvenement,
  dateDernierMouvement,
  derniersSignesParType,
  enregistrerBattements,
  enregistrerEvenements,
  enregistrerRelance,
  enregistrerRelanceSiNouvelle,
  enregistrerSigneVie,
  enregistrerTest,
  listerRelances,
  listerSignesVie,
  listerTests,
  remplacerContacts,
} from "./qg";

const heure = (h: number) => new Date(Date.UTC(2026, 11, 3, h));

describe("données du QG", () => {
  beforeEach(() => {
    process.env.DB_PATH = ":memory:";
  });
  afterEach(() => {
    fermerDb();
    delete process.env.DB_PATH;
  });

  it("part d'un historique vide", () => {
    expect(listerTests()).toEqual([]);
    expect(listerSignesVie()).toEqual([]);
    expect(dateDernierMouvement()).toBeNull();
    expect(derniersSignesParType()).toEqual([]);
    expect(listerRelances()).toEqual([]);
  });

  it("enregistre les tests et les relit du plus récent au plus ancien", () => {
    enregistrerTest({ tempsMedianMs: 320, fauxDeparts: 0, niveau: "bonne" }, heure(20));
    enregistrerTest({ tempsMedianMs: 650, fauxDeparts: 1, niveau: "degradee" }, heure(21));
    expect(listerTests()).toMatchObject([
      { date: "2026-12-03T21:00:00.000Z", tempsMedianMs: 650, fauxDeparts: 1, niveau: "degradee" },
      { date: "2026-12-03T20:00:00.000Z", tempsMedianMs: 320, fauxDeparts: 0, niveau: "bonne" },
    ]);
    expect(listerTests(1)).toMatchObject([{ id: 2 }]);
  });

  it("enregistre les check-ins et les mouvements", () => {
    enregistrerSigneVie("checkin", null, heure(20));
    enregistrerSigneVie("mouvement", 2.4, heure(22));
    expect(listerSignesVie()).toMatchObject([
      { date: "2026-12-03T22:00:00.000Z", type: "mouvement", intensite: 2.4 },
      { date: "2026-12-03T20:00:00.000Z", type: "checkin", intensite: null },
    ]);
    enregistrerSigneVie("mouvement", 3, heure(21));
    enregistrerSigneVie("checkin", null, heure(23));
    expect(dateDernierMouvement()).toBe("2026-12-03T22:00:00.000Z");
  });

  it("garde le dernier check-in visible derrière une longue suite de mouvements", () => {
    enregistrerSigneVie("checkin", null, heure(1));
    for (let h = 2; h < 20; h++) enregistrerSigneVie("mouvement", 2, heure(h));
    expect(listerSignesVie().map((s) => s.type)).not.toContain("checkin");
    expect(derniersSignesParType()).toEqual(
      expect.arrayContaining([
        { type: "checkin", date: "2026-12-03T01:00:00.000Z" },
        { type: "mouvement", date: "2026-12-03T19:00:00.000Z" },
      ]),
    );
  });

  it("enregistre les relances sans réponse à part, sans toucher aux signes de vie", () => {
    enregistrerRelance(heure(20));
    enregistrerRelance(heure(21));
    expect(listerRelances()).toEqual([
      { id: 2, date: "2026-12-03T21:00:00.000Z" },
      { id: 1, date: "2026-12-03T20:00:00.000Z" },
    ]);
    expect(listerRelances(1)).toHaveLength(1);
    expect(listerSignesVie()).toEqual([]);
  });
});

describe("télé-assistance : écritures", () => {
  const RECU = new Date("2026-12-04T10:30:00.000Z");
  let n = 0;
  const id = () => `id-test-${String(++n).padStart(4, "0")}`;
  const a = (hhmm: string) => `2026-12-04T${hhmm}:00.000Z`;
  const battement = (hhmm: string, activite: BattementEntrant["activite"] = null): BattementEntrant => ({
    id: id(),
    mesureLe: a(hhmm),
    raison: "periodique",
    position: { lat: -22.67, lon: 14.53, precisionM: 8, mesureeLe: a(hhmm) },
    batterie: { niveau: 0.5, enCharge: true },
    activite,
  });
  const evenement = (type: TypeEvenement, hhmm: string, extra: Partial<EvenementEntrant> = {}): EvenementEntrant => ({
    id: id(),
    type,
    date: a(hhmm),
    position: null,
    ...extra,
  });
  const lignes = (sql: string) => getDb().prepare(sql).all();
  const evenementsClos = () => lignes("SELECT type, date, clos_le, clos_par FROM evenements_qg ORDER BY date, id");

  beforeEach(() => {
    process.env.DB_PATH = ":memory:";
  });
  afterEach(() => {
    fermerDb();
    delete process.env.DB_PATH;
  });

  it("enregistre un battement complet, accepte un renvoi sans seconde ligne", () => {
    const b = battement("10:00");
    expect(enregistrerBattements([b], RECU)).toEqual({ acceptes: [b.id], refuses: [] });
    expect(enregistrerBattements([b], RECU)).toEqual({ acceptes: [b.id], refuses: [] });
    expect(lignes("SELECT id_client, mesure_le, recu_le, raison, lat, lon, precision_m, batterie, en_charge, mouvement FROM battements_qg")).toEqual([
      { id_client: b.id, mesure_le: a("10:00"), recu_le: RECU.toISOString(), raison: "periodique", lat: -22.67, lon: 14.53, precision_m: 8, batterie: 0.5, en_charge: 1, mouvement: null },
    ]);
  });

  it("enregistre un battement sans position, batterie ni activité", () => {
    enregistrerBattements([{ ...battement("10:00"), position: null, batterie: null, activite: { mouvement: false, intensiteMax: null } }], RECU);
    expect(lignes("SELECT lat, batterie, en_charge, mouvement FROM battements_qg")).toEqual([{ lat: null, batterie: null, en_charge: null, mouvement: 0 }]);
  });

  it("purge les battements de plus de 7 jours", () => {
    enregistrerBattements([{ ...battement("10:00"), mesureLe: "2026-11-26T10:00:00.000Z" }, battement("10:10")], RECU);
    expect(lignes("SELECT mesure_le FROM battements_qg")).toEqual([{ mesure_le: a("10:10") }]);
  });

  it("fait d'un vrai mouvement un signe de vie, au plus un par 5 min, même rejoué dans le désordre", () => {
    const bouge = { mouvement: true, intensiteMax: 3 };
    enregistrerBattements([battement("10:06", bouge), battement("10:00", bouge), battement("10:03", bouge)], RECU);
    enregistrerBattements([battement("09:58", bouge), battement("10:11", { mouvement: true, intensiteMax: 900 })], RECU);
    expect(listerSignesVie().map((s) => [s.date, s.intensite])).toEqual([
      [a("10:11"), INTENSITE_MAX],
      [a("10:06"), 3],
      [a("10:00"), 3],
    ]);
  });

  it("ne fait pas d'un téléphone immobile ou d'une secousse légère un signe de vie", () => {
    enregistrerBattements([battement("10:00", { mouvement: false, intensiteMax: 5 }), battement("10:10", { mouvement: true, intensiteMax: 0.4 })], RECU);
    expect(listerSignesVie()).toEqual([]);
  });

  it("un check-in clôt les chutes antérieures seulement, même rejoués dans le désordre, jamais un SOS", () => {
    const chute = evenement("chute", "10:00");
    const sos = evenement("sos", "09:40");
    expect(enregistrerEvenements([chute, evenement("checkin", "09:50"), sos], RECU).acceptes).toHaveLength(3);
    expect(evenementsClos()).toEqual([
      { type: "sos", date: a("09:40"), clos_le: null, clos_par: null },
      { type: "checkin", date: a("09:50"), clos_le: null, clos_par: null },
      { type: "chute", date: a("10:00"), clos_le: null, clos_par: null },
    ]);
    enregistrerEvenements([evenement("checkin", "10:05")], RECU);
    expect(evenementsClos()).toContainEqual({ type: "chute", date: a("10:00"), clos_le: a("10:05"), clos_par: "explorateur" });
    expect(evenementsClos()).toContainEqual({ type: "sos", date: a("09:40"), clos_le: null, clos_par: null });
    expect(listerSignesVie().map((s) => s.type)).toEqual(["checkin", "checkin"]);
  });

  it("une chute reçue après le check-in qui y répond est close tout de suite", () => {
    enregistrerEvenements([evenement("checkin", "10:05")], RECU);
    enregistrerEvenements([evenement("chute", "10:00"), evenement("chute", "10:10")], RECU);
    expect(evenementsClos().filter((e) => e.type === "chute")).toEqual([
      { type: "chute", date: a("10:00"), clos_le: a("10:05"), clos_par: "explorateur" },
      { type: "chute", date: a("10:10"), clos_le: null, clos_par: null },
    ]);
  });

  it("une annulation ne clôt que les SOS qui la précèdent (égalité comprise), le visé ou tous", () => {
    const vise = evenement("sos", "10:00");
    const autre = evenement("sos", "10:00");
    enregistrerEvenements([evenement("sos_annule", "09:55"), vise, autre, evenement("sos_annule", "10:00", { cible: vise.id })], RECU);
    expect(lignes("SELECT id_client, clos_le FROM evenements_qg WHERE type = 'sos' ORDER BY id")).toEqual([
      { id_client: vise.id, clos_le: a("10:00") },
      { id_client: autre.id, clos_le: null },
    ]);
    enregistrerEvenements([evenement("sos_annule", "10:20")], RECU);
    expect(lignes("SELECT clos_le FROM evenements_qg WHERE type = 'sos' AND clos_le IS NULL")).toEqual([]);
  });

  it("un SOS reçu après son annulation est clos tout de suite", () => {
    const sos = evenement("sos", "10:00");
    enregistrerEvenements([evenement("sos_annule", "10:02", { cible: sos.id })], RECU);
    enregistrerEvenements([sos, evenement("sos", "10:05")], RECU);
    expect(lignes("SELECT date, clos_le FROM evenements_qg WHERE type = 'sos' ORDER BY date")).toEqual([
      { date: a("10:00"), clos_le: a("10:02") },
      { date: a("10:05"), clos_le: null },
    ]);
  });

  it("dédoublonne les relances sans réponse et ignore les renvois d'événements", () => {
    const relance = evenement("relance_sans_reponse", "10:00");
    enregistrerEvenements([relance, evenement("relance_sans_reponse", "10:01")], RECU);
    enregistrerEvenements([relance], RECU);
    expect(listerRelances()).toEqual([{ id: 1, date: a("10:00") }]);
    expect(lignes("SELECT COUNT(*) AS n FROM evenements_qg")).toEqual([{ n: 2 }]);
    enregistrerEvenements([evenement("checkin", "10:05"), evenement("relance_sans_reponse", "10:30")], RECU);
    expect(listerRelances()).toHaveLength(2);
    expect(enregistrerRelanceSiNouvelle(heure(23))).toBe(false);
  });

  it("garde la fin de pause et la position d'un événement", () => {
    const position = { lat: -22.6, lon: 14.5, precisionM: null, mesureeLe: a("09:59") };
    enregistrerEvenements([evenement("pause", "10:00", { jusqua: a("18:00"), position }), evenement("reprise", "11:00")], RECU);
    expect(lignes("SELECT type, jusqua, lat, precision_m, position_le FROM evenements_qg ORDER BY id")).toEqual([
      { type: "pause", jusqua: a("18:00"), lat: -22.6, precision_m: null, position_le: a("09:59") },
      { type: "reprise", jusqua: null, lat: null, precision_m: null, position_le: null },
    ]);
  });

  it("annule toute l'écriture d'un paquet en cas d'erreur", () => {
    const invalide = { ...battement("10:05"), position: { lat: 120, lon: 0, precisionM: null, mesureeLe: a("10:05") } };
    expect(() => enregistrerBattements([battement("10:00"), invalide], RECU)).toThrow(/CHECK/);
    expect(lignes("SELECT COUNT(*) AS n FROM battements_qg")).toEqual([{ n: 0 }]);
  });

  it("remplace la liste des contacts d'urgence", () => {
    remplacerContacts([{ nom: "Léa", telephone: "0612345678" }, { nom: "Base", telephone: "+264 61 000 000" }], RECU);
    remplacerContacts([{ nom: "Base", telephone: "+264 61 000 000" }], RECU);
    expect(lignes("SELECT rang, nom, telephone, mis_a_jour_le FROM contacts_urgence_qg")).toEqual([
      { rang: 0, nom: "Base", telephone: "+264 61 000 000", mis_a_jour_le: RECU.toISOString() },
    ]);
  });

  it("garde le premier opérateur qui acquitte une alerte", () => {
    acquitter("sos:1", "Buzz", RECU);
    acquitter("sos:1", "Woody", new Date(RECU.getTime() + 1000));
    expect(lignes("SELECT cle, par, le FROM acquittements_qg")).toEqual([{ cle: "sos:1", par: "Buzz", le: RECU.toISOString() }]);
  });

  it("clôt un SOS ou une chute ouverts, une seule fois, et rien d'autre", () => {
    enregistrerEvenements([evenement("sos", "10:00"), evenement("checkin", "10:01"), evenement("chute", "10:02")], RECU);
    expect(cloreEvenement(1, "Buzz", RECU)).toBe(true);
    expect(cloreEvenement(1, "Woody", RECU)).toBe(false);
    expect(cloreEvenement(2, "Buzz", RECU)).toBe(false);
    expect(cloreEvenement(3, "Buzz", RECU)).toBe(true);
    expect(cloreEvenement(99, "Buzz", RECU)).toBe(false);
    expect(lignes("SELECT clos_par FROM evenements_qg ORDER BY id")).toEqual([{ clos_par: "Buzz" }, { clos_par: null }, { clos_par: "Buzz" }]);
  });
});
