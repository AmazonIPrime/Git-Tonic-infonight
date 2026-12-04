import { describe, expect, it } from "vitest";
import type { TestEnregistre } from "./qg";
import type { ChaleurQg, PositionQg, TypeEvenement } from "./qg-contrat";
import {
  consoliderEtat,
  HEURES_TRACE,
  JOURNAL_MAX,
  tendanceVigilance,
  type BattementLu,
  type EntreesEtat,
  type EvenementLu,
} from "./qg-etat";
import { validerCle } from "./qg-validation";
import type { AlerteRobot } from "./sante-robots";

const MAINTENANT = new Date("2026-12-04T10:00:00.000Z");
const a = (hhmm: string) => `2026-12-04T${hhmm}:00.000Z`;
const position = (hhmm: string, lat = -22.67): PositionQg => ({ lat, lon: 14.53, precisionM: 8, mesureeLe: a(hhmm) });

function entrees(e: Partial<EntreesEtat> = {}): EntreesEtat {
  return {
    tests: [],
    derniersSignes: [],
    signesRecents: [],
    relances: [],
    battements: [],
    evenements: [],
    acquittements: [],
    chaleur: null,
    robots: [],
    trajet: null,
    contacts: { liste: [], misAJourLe: null },
    ...e,
  };
}
const checkin = (hhmm: string) => ({ derniersSignes: [{ type: "checkin" as const, date: a(hhmm) }], signesRecents: [{ id: 1, type: "checkin" as const, date: a(hhmm), intensite: null }] });
const battement = (hhmm: string, extra: Partial<BattementLu> = {}): BattementLu => ({ id: 1, mesureLe: a(hhmm), position: position(hhmm), batterie: null, ...extra });
let n = 0;
const evenement = (type: TypeEvenement, hhmm: string, extra: Partial<EvenementLu> = {}): EvenementLu => ({
  id: ++n,
  type,
  date: a(hhmm),
  position: null,
  jusqua: null,
  cible: null,
  clos: null,
  ...extra,
});
const test = (hhmm: string, tempsMedianMs: number, niveau: TestEnregistre["niveau"] = "bonne"): TestEnregistre => ({ date: a(hhmm), tempsMedianMs, fauxDeparts: 0, niveau });
const chaleur = (niveau: ChaleurQg["niveau"]): ChaleurQg => ({ niveau, titre: `Risque de coup de chaleur : ${String(niveau).toUpperCase()}`, reporter: true, recommandation: null, calculeLe: MAINTENANT.toISOString() });
const robot = (id: number, rouge: boolean): AlerteRobot => ({ id, robot: "CH2019", signale: a("09:00"), titre: "Serpent zone nord", gravite: "haute", rouge, ancienne: false });
const cles = (e: Partial<EntreesEtat>, maintenant = MAINTENANT) => consoliderEtat(entrees(e), maintenant).constats.map((c) => c.cle);

describe("tendance de vigilance", () => {
  it("sans test ni moyenne possible", () => {
    expect(tendanceVigilance([])).toEqual({ serie: [], dernier: null, moyenneMs: null, ecartPourcent: null, ralentissement: false });
    expect(tendanceVigilance([test("09:00", 400)])).toMatchObject({ dernier: { tempsMedianMs: 400 }, moyenneMs: null });
    expect(tendanceVigilance([test("09:00", 400), test("09:10", 400), test("09:20", 400)]).moyenneMs).toBeNull();
  });

  it("compare le dernier test à la moyenne des précédents, dans l'ordre chronologique", () => {
    const t = tendanceVigilance([test("09:30", 480), test("09:00", 380), test("09:10", 400), test("09:20", 420)]);
    expect(t.serie.map((m) => m.tempsMedianMs)).toEqual([380, 400, 420, 480]);
    expect(t).toMatchObject({ moyenneMs: 400, ecartPourcent: 20, ralentissement: true });
  });

  it("ne parle pas de ralentissement sous 20 % et garde 20 tests au plus", () => {
    const tests = Array.from({ length: 25 }, (_, i) => test(`0${Math.floor(i / 10)}:${String((i % 10) * 5).padStart(2, "0")}`, 400));
    const t = tendanceVigilance([...tests, test("09:59", 470)]);
    expect(t.serie).toHaveLength(20);
    expect(t).toMatchObject({ ecartPourcent: 18, ralentissement: false });
  });
});

describe("état consolidé du QG", () => {
  it("base vide : à surveiller, avec la consigne d'activer le téléphone", () => {
    const etat = consoliderEtat(entrees(), MAINTENANT);
    expect(etat).toMatchObject({ statut: "surveiller", constats: [{ cle: "aucun:donnee" }], alerteNonAcquittee: false, dernierSigne: null, position: null, trace: [] });
    expect(etat.raison).toContain("active la télé-assistance");
  });

  it("tout va bien : raison avec l'âge du dernier signe de vie", () => {
    const etat = consoliderEtat(entrees({ ...checkin("09:50"), battements: [battement("09:58")] }), MAINTENANT);
    expect(etat).toMatchObject({ statut: "ok", constats: [], raison: "Tout va bien : dernier signe de vie il y a 10 min." });
    expect(etat.dernierSigne).toEqual({ type: "checkin", date: a("09:50"), minutesDepuis: 10 });
  });

  it("téléphone vivant sans signe de vie : à surveiller (aucun signe)", () => {
    expect(cles({ battements: [battement("09:58")] })).toEqual(["aucun:signe"]);
  });

  it("SOS et chute ouverts en alerte, avant tout le reste, avec position et heure marquée", () => {
    const sos = evenement("sos", "09:55", { position: position("09:54") });
    const chute = evenement("chute", "09:50");
    const etat = consoliderEtat(entrees({ ...checkin("09:58"), robots: [robot(4, true)], evenements: [sos, chute, evenement("sos", "09:00", { clos: { le: a("09:01"), par: "explorateur" } })] }), MAINTENANT);
    expect(etat.statut).toBe("alerte");
    expect(etat.constats.map((c) => c.cle)).toEqual([`sos:${sos.id}`, `chute:${chute.id}`, "robot:4"]);
    expect(etat.constats[0].message).toBe(`SOS déclenché à [[${a("09:55")}]], position -22.67000, 14.53000 (± 8 m).`);
    expect(etat.constats[1].message).toBe(`Chute détectée à [[${a("09:50")}]], pas de réponse à « Tu es tombé ? ».`);
    expect(etat.raison).toBe(etat.constats[0].message);
    expect(etat.alerteNonAcquittee).toBe(true);
  });

  it("plusieurs SOS ouverts font un seul constat, à la clé du dernier : un nouveau SOS après une prise en charge sonne de nouveau", () => {
    const premier = evenement("sos", "09:50", { position: position("09:49") });
    const dernier = evenement("sos", "09:55", { position: position("09:54") });
    const etat = consoliderEtat(entrees({ ...checkin("09:58"), evenements: [premier, dernier] }), MAINTENANT);
    expect(etat.constats).toHaveLength(1);
    expect(etat.constats[0].cle).toBe(`sos:${dernier.id}`);
    expect(etat.constats[0].message).toBe(`SOS 2 fois depuis [[${a("09:50")}]], dernier à [[${a("09:55")}]], position -22.67000, 14.53000 (± 8 m).`);
    const pris = [{ cle: `sos:${dernier.id}`, par: "Léa", le: a("09:56") }];
    const acquitte = consoliderEtat(entrees({ ...checkin("09:58"), evenements: [premier, dernier], acquittements: pris }), MAINTENANT);
    expect(acquitte.alerteNonAcquittee).toBe(false);
    expect(acquitte.journal.filter((j) => j.type === "sos").map((j) => j.acquittement?.par)).toEqual(["Léa", "Léa"]);
    const encore = evenement("sos", "09:57");
    const nouveau = consoliderEtat(entrees({ ...checkin("09:58"), evenements: [premier, dernier, encore], acquittements: pris }), MAINTENANT);
    expect(nouveau.alerteNonAcquittee).toBe(true);
    expect(nouveau.constats[0].cle).toBe(`sos:${encore.id}`);
  });

  it("SOS sans position", () => {
    expect(consoliderEtat(entrees({ evenements: [evenement("sos", "09:55")] }), MAINTENANT).raison).toContain("position inconnue");
  });

  it("reprend les règles existantes : relance sans réponse, inactivité, vigilance", () => {
    expect(cles({ ...checkin("09:00"), relances: [{ id: 1, date: a("09:30") }] })).toEqual([`relance:${a("09:30")}`, `inactivite:${a("09:00")}`]);
    expect(cles({ ...checkin("09:55"), tests: [test("09:40", 700, "degradee")] })).toEqual([`vigilance:${a("09:40")}`]);
    expect(cles({ ...checkin("09:55"), tests: [test("09:40", 500, "moyenne")] })).toEqual([`vigilance:${a("09:40")}`]);
  });

  it("chaleur critique en alerte, élevée à surveiller, sinon rien", () => {
    expect(consoliderEtat(entrees({ ...checkin("09:55"), chaleur: chaleur("critique") }), MAINTENANT).constats).toMatchObject([{ cle: "chaleur:2026-12-04", gravite: "alerte" }]);
    expect(consoliderEtat(entrees({ ...checkin("09:55"), chaleur: chaleur("élevé") }), MAINTENANT).constats).toMatchObject([{ gravite: "surveiller" }]);
    expect(cles({ ...checkin("09:55"), chaleur: chaleur("modéré") })).toEqual([]);
    expect(cles({ ...checkin("09:55"), chaleur: chaleur(null) })).toEqual([]);
  });

  it("signale un ralentissement par rapport à sa propre moyenne", () => {
    const tests = [test("09:00", 380), test("09:10", 400), test("09:20", 420), test("09:50", 500)];
    const etat = consoliderEtat(entrees({ ...checkin("09:55"), tests }), MAINTENANT);
    expect(etat.constats).toMatchObject([{ cle: `ralentissement:${a("09:50")}`, message: "Réactions 25 % plus lentes que sa moyenne (500 ms contre 400 ms)." }]);
  });

  it("téléphone muet depuis 15 min : à surveiller", () => {
    expect(cles({ ...checkin("09:55"), battements: [battement("09:46")] })).toEqual([]);
    const etat = consoliderEtat(entrees({ ...checkin("09:55"), battements: [battement("09:45")] }), MAINTENANT);
    expect(etat.constats).toMatchObject([{ cle: `silence:${a("09:45")}`, message: `Téléphone de l'explorateur muet depuis 15 min (dernier envoi à [[${a("09:45")}]]).` }]);
  });

  it.each([
    [{ niveau: 0.15, enCharge: false }, "Batterie du téléphone à 15 %, hors charge."],
    [{ niveau: 0.2, enCharge: null }, "Batterie du téléphone à 20 %."],
  ])("batterie faible hors charge (%j)", (batterie, message) => {
    const etat = consoliderEtat(entrees({ ...checkin("09:55"), battements: [battement("09:50", { batterie }), battement("09:58")] }), MAINTENANT);
    expect(etat.constats).toMatchObject([{ cle: `batterie:${a("09:50")}`, message }]);
    expect(etat.telephone.batterie).toEqual({ ...batterie, mesureeLe: a("09:50") });
  });

  it.each([{ niveau: 0.15, enCharge: true }, { niveau: 0.21, enCharge: false }])("batterie sans souci (%j)", (batterie) => {
    expect(cles({ ...checkin("09:55"), battements: [battement("09:58", { batterie })] })).toEqual([]);
  });

  it("ne garde que les alertes robots rouges", () => {
    expect(cles({ ...checkin("09:55"), robots: [robot(1, false), robot(2, true)] })).toEqual(["robot:2"]);
  });

  describe("pause demandée par l'explorateur", () => {
    const pause = evenement("pause", "06:00", { jusqua: a("12:00") });
    const situation = { ...checkin("05:50"), battements: [battement("05:55")] };

    it("avant : la pause n'a pas commencé, les règles normales s'appliquent", () => {
      expect(cles({ ...situation, evenements: [pause] }, new Date(a("05:58")))).toEqual([]);
    });

    it("pendant : ni inactivité ni silence, mais la pause est dite", () => {
      const etat = consoliderEtat(entrees({ ...situation, evenements: [pause] }), MAINTENANT);
      expect(etat.constats).toMatchObject([{ cle: `pause:${a("06:00")}`, gravite: "surveiller", message: `Télé-assistance en pause jusqu'à [[${a("12:00")}]], demandée par l'explorateur.` }]);
      expect(etat.telephone.pause).toEqual({ depuis: a("06:00"), jusqua: a("12:00") });
    });

    it("pendant : SOS, chute et relance restent en alerte", () => {
      const evenements = [pause, evenement("sos", "09:00"), evenement("chute", "09:10")];
      const prefixes = cles({ ...situation, evenements, relances: [{ id: 1, date: a("09:20") }] }).map((c) => c.split(":")[0]);
      expect(prefixes).toEqual(["sos", "chute", "relance", "pause"]);
    });

    it("après : alerte 30 min après la fin si rien n'a suivi, pas avant", () => {
      expect(cles({ ...situation, evenements: [pause] }, new Date(a("12:29")))).toEqual([`silence:${a("05:55")}`]);
      const etat = consoliderEtat(entrees({ ...situation, evenements: [pause] }), new Date(a("12:30")));
      expect(etat.constats[0]).toMatchObject({ cle: `inactivite:pause:${a("06:00")}`, message: `Aucun signe de vie depuis la fin de la pause ([[${a("12:00")}]]).` });
      expect(etat.telephone.pause).toBeNull();
    });

    it("une reprise finit la pause plus tôt ; un signe de vie après la pause compte normalement", () => {
      const reprise = evenement("reprise", "08:00");
      expect(cles({ ...situation, evenements: [pause, reprise] }, new Date(a("08:31")))[0]).toBe(`inactivite:pause:${a("06:00")}`);
      expect(cles({ ...checkin("12:10"), evenements: [pause] }, new Date(a("12:20")))).toEqual([]);
      expect(cles({ ...checkin("12:10"), evenements: [pause] }, new Date(a("12:40")))).toEqual([`inactivite:${a("12:10")}`]);
    });

    it("l'inactivité d'après la pause a sa propre clé : une prise en charge d'avant la pause ne la rend pas muette", () => {
      const avant = cles({ ...situation }, new Date(a("06:30")));
      const apres = cles({ ...situation, evenements: [pause] }, new Date(a("12:30")));
      expect(avant).toEqual([`inactivite:${a("05:50")}`, `silence:${a("05:55")}`]);
      expect(apres[0]).toBe(`inactivite:pause:${a("06:00")}`);
      expect(apres).not.toContain(avant[0]);
    });

    it("le journal affiche la fin de pause bornée à 12 h", () => {
      const longue = evenement("pause", "06:00", { jusqua: "2026-12-05T06:00:00.000Z" });
      const titre = consoliderEtat(entrees({ evenements: [longue] }), MAINTENANT).journal.find((j) => j.type === "pause")?.titre;
      expect(titre).toBe(`Pause demandée jusqu'à [[${a("18:00")}]]`);
    });

    it("borne une pause enregistrée trop longue à 12 h", () => {
      const longue = evenement("pause", "06:00", { jusqua: "2026-12-05T06:00:00.000Z" });
      expect(cles({ ...situation, evenements: [longue] }, new Date(a("18:01")))).not.toContain(`pause:${a("06:00")}`);
    });
  });

  it("acquittement : l'alerte prise en charge ne sonne plus, les autres si", () => {
    const sos = evenement("sos", "09:55");
    const acquittements = [{ cle: `sos:${sos.id}`, par: "Buzz", le: a("09:56") }];
    const etat = consoliderEtat(entrees({ ...checkin("09:55"), evenements: [sos], acquittements }), MAINTENANT);
    expect(etat.constats[0].acquittement).toEqual({ par: "Buzz", le: a("09:56") });
    expect(etat.alerteNonAcquittee).toBe(false);
    const deux = consoliderEtat(entrees({ ...checkin("09:55"), evenements: [sos, evenement("chute", "09:57")], acquittements }), MAINTENANT);
    expect(deux.alerteNonAcquittee).toBe(true);
  });

  it("des clés uniques, stables d'un rafraîchissement à l'autre et acceptées par l'action de prise en charge", () => {
    const tout: Partial<EntreesEtat> = {
      ...checkin("08:00"),
      tests: [test("07:00", 380), test("07:10", 400), test("07:20", 420), test("09:50", 900, "degradee")],
      relances: [{ id: 1, date: a("09:52") }],
      battements: [battement("09:00", { batterie: { niveau: 0.1, enCharge: false } })],
      evenements: [evenement("sos", "09:55"), evenement("chute", "09:56")],
      chaleur: chaleur("critique"),
      robots: [robot(1, true), robot(2, true)],
    };
    const premier = cles(tout);
    expect(premier).toHaveLength(10);
    expect(new Set(premier).size).toBe(premier.length);
    expect(premier.every((c) => validerCle(c) === c)).toBe(true);
    expect(cles(tout, new Date(MAINTENANT.getTime() + 15_000))).toEqual(premier);
    expect(validerCle(cles({})[0])).toBe("aucun:donnee");
    expect(validerCle(cles({ battements: [battement("09:58")] })[0])).toBe("aucun:signe");
  });

  it("position la plus récente (battement ou événement) et trace des 6 dernières heures, sans doublon", () => {
    const vieux = battement("03:59", { position: position("03:59", -22.0) });
    const b1 = battement("09:00", { position: position("09:00", -22.1) });
    const b2 = battement("09:30", { position: position("09:30", -22.2) });
    const sos = evenement("sos", "09:40", { position: position("09:40", -22.3) });
    const etat = consoliderEtat(entrees({ ...checkin("09:55"), battements: [b2, vieux, b1, { ...b1, id: 9 }, battement("09:50", { position: null })], evenements: [sos] }), MAINTENANT);
    expect(etat.position).toEqual(position("09:40", -22.3));
    expect(etat.trace.map((p) => p.lat)).toEqual([-22.1, -22.2]);
    expect(HEURES_TRACE).toBe(6);
    expect(etat.telephone).toMatchObject({ dernierBattement: a("09:50"), minutesDepuisBattement: 10, batterie: null, pause: null });
  });

  it("journal unifié du plus récent au plus ancien, sans doublon de check-in ni de relance", () => {
    const sos = evenement("sos", "09:20", { position: position("09:19") });
    const clos = evenement("chute", "09:10", { clos: { le: a("09:12"), par: "explorateur" } });
    const etat = consoliderEtat(
      entrees({
        derniersSignes: [{ type: "checkin", date: a("09:30") }],
        signesRecents: [
          { id: 7, type: "checkin", date: a("09:30"), intensite: null },
          { id: 8, type: "mouvement", date: a("09:05"), intensite: 2.4 },
        ],
        tests: [{ ...test("09:00", 650, "degradee"), id: 3 }, test("08:00", 500, "moyenne")],
        relances: [{ id: 2, date: a("08:30") }],
        evenements: [
          sos,
          clos,
          evenement("checkin", "09:30"),
          evenement("relance_sans_reponse", "08:30"),
          evenement("sos_annule", "09:40"),
          evenement("chute_annulee", "09:45"),
          evenement("pause", "09:50", { jusqua: a("11:00") }),
          evenement("reprise", "09:55"),
        ],
        acquittements: [{ cle: `sos:${sos.id}`, par: "Buzz", le: a("09:25") }, { cle: "robot:5", par: "Woody", le: a("09:26") }],
      }),
      MAINTENANT,
    );
    expect(etat.journal.map((j) => j.type)).toEqual([
      "reprise",
      "pause",
      "chute_annulee",
      "sos_annule",
      "checkin",
      "acquittement",
      "acquittement",
      "sos",
      "chute",
      "mouvement",
      "test",
      "relance_sans_reponse",
      "test",
    ]);
    const parType = (type: string) => etat.journal.find((j) => j.type === type);
    expect(parType("sos")).toMatchObject({ idEvenement: sos.id, acquittement: { par: "Buzz" }, position: { lat: -22.67, lon: 14.53 }, gravite: "alerte" });
    expect(parType("chute")).toMatchObject({ idEvenement: null, clos: { par: "explorateur" } });
    expect(parType("pause")?.titre).toBe(`Pause demandée jusqu'à [[${a("11:00")}]]`);
    expect(parType("mouvement")).toMatchObject({ detail: "intensité 2.4 m/s²", gravite: "info" });
    expect(etat.journal.filter((j) => j.type === "acquittement").map((j) => j.detail)).toEqual(["Alerte robot", "Alerte SOS"]);
    expect(etat.journal.find((j) => j.id === "test:3")).toMatchObject({ gravite: "alerte", titre: "Test de vigilance : dégradée" });
    expect(etat.journal.find((j) => j.id === `test:${a("08:00")}`)?.gravite).toBe("surveiller");
  });

  it("borne le journal à 50 entrées", () => {
    const signesRecents = Array.from({ length: 60 }, (_, i) => ({ id: i, type: "mouvement" as const, date: new Date(MAINTENANT.getTime() - i * 60_000).toISOString(), intensite: 2 }));
    expect(consoliderEtat(entrees({ signesRecents, derniersSignes: [{ type: "mouvement", date: a("10:00") }] }), MAINTENANT).journal).toHaveLength(JOURNAL_MAX);
  });

  it("transmet trajet, contacts, robots et chaleur tels quels", () => {
    const trajet = { id: 1, nom: "Dunes", creeLe: a("08:00"), points: [{ lat: -22.6, lon: 14.5 }] };
    const contacts = { liste: [{ nom: "Léa", telephone: "0612345678" }], misAJourLe: a("08:00") };
    const etat = consoliderEtat(entrees({ ...checkin("09:55"), trajet, contacts, robots: [robot(1, false)], chaleur: chaleur("faible") }), MAINTENANT);
    expect(etat).toMatchObject({ trajet, contacts, robots: [{ id: 1 }], chaleur: { niveau: "faible" }, genereLe: MAINTENANT.toISOString() });
  });
});
