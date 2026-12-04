import { describe, expect, it } from "vitest";
import { BORNES_ENVOI } from "./qg-contrat";
import {
  normaliserDate,
  telephoneValide,
  validerCle,
  validerContacts,
  validerEvenement,
  validerIdClient,
  validerOperateur,
  validerPosition,
  validerRequeteBattement,
  validerRequeteEvenement,
} from "./qg-validation";

const RECU = new Date("2026-12-04T10:00:00.000Z");
const ID = "1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed";
const position = { lat: -22.67, lon: 14.53, precisionM: 12, mesureeLe: "2026-12-04T09:58:00Z" };
const battement = { id: ID, mesureLe: "2026-12-04T09:59:00Z", raison: "periodique", position, batterie: null, activite: null };
const evenement = { id: ID, type: "sos", date: "2026-12-04T09:59:00Z", position: null };

describe("normaliserDate", () => {
  it("remet la date en ISO canonique", () => {
    expect(normaliserDate("2026-12-04T11:59:00+02:00", RECU)).toBe("2026-12-04T09:59:00.000Z");
  });
  it("ramène une date future à l'heure de réception", () => {
    expect(normaliserDate("2026-12-05T00:00:00Z", RECU)).toBe(RECU.toISOString());
  });
  it("garde une date de 30 jours mais refuse au-delà", () => {
    expect(normaliserDate("2026-11-04T10:00:00Z", RECU)).toBe("2026-11-04T10:00:00.000Z");
    expect(normaliserDate("2026-11-04T09:59:59Z", RECU)).toBeNull();
  });
  it.each([undefined, null, 12, "", "   ", "pas une date"])("refuse %s", (v) => {
    expect(normaliserDate(v, RECU)).toBeNull();
  });
});

describe("validerIdClient", () => {
  it("accepte un UUID et les bornes de longueur", () => {
    expect(validerIdClient(ID)).toBe(ID);
    expect(validerIdClient("a".repeat(BORNES_ENVOI.idClientMin))).not.toBeNull();
    expect(validerIdClient("a".repeat(BORNES_ENVOI.idClientMax))).not.toBeNull();
  });
  it.each([42, "court", "a".repeat(65), "abc def ghi", "abcdefgh;DROP"])("refuse %s", (v) => {
    expect(validerIdClient(v)).toBeNull();
  });
});

describe("validerPosition", () => {
  it("accepte une position réelle, précision inconnue comprise", () => {
    expect(validerPosition(position, RECU)).toEqual({ ...position, mesureeLe: "2026-12-04T09:58:00.000Z" });
    expect(validerPosition({ ...position, precisionM: undefined }, RECU)?.precisionM).toBeNull();
  });
  it.each([
    ["pas un objet", "ici"],
    ["latitude hors bornes", { ...position, lat: 91 }],
    ["longitude hors bornes", { ...position, lon: -181 }],
    ["latitude infinie", { ...position, lat: Infinity }],
    ["longitude texte", { ...position, lon: "14" }],
    ["précision négative", { ...position, precisionM: -1 }],
    ["précision texte", { ...position, precisionM: "5" }],
    ["date illisible", { ...position, mesureeLe: "hier" }],
  ])("refuse : %s", (_, v) => {
    expect(validerPosition(v, RECU)).toBeNull();
  });
});

describe("validerRequeteBattement", () => {
  it("valide un battement complet", () => {
    const complet = { ...battement, batterie: { niveau: 0.42, enCharge: false }, activite: { mouvement: true, intensiteMax: 3.1 } };
    expect(validerRequeteBattement({ battements: [complet] }, RECU)).toEqual({
      valides: [
        {
          id: ID,
          mesureLe: "2026-12-04T09:59:00.000Z",
          raison: "periodique",
          position: { ...position, mesureeLe: "2026-12-04T09:58:00.000Z" },
          batterie: { niveau: 0.42, enCharge: false },
          activite: { mouvement: true, intensiteMax: 3.1 },
        },
      ],
      refuses: [],
    });
  });
  it("accepte batterie et activité sans détail, et l'absence de position", () => {
    const tri = validerRequeteBattement(
      { battements: [{ ...battement, position: undefined, batterie: { niveau: 1 }, activite: { mouvement: false } }] },
      RECU,
    );
    expect(tri?.valides[0]).toMatchObject({ position: null, batterie: { niveau: 1, enCharge: null }, activite: { mouvement: false, intensiteMax: null } });
  });
  it.each([
    ["date illisible", { mesureLe: "x" }],
    ["raison inconnue", { raison: "magie" }],
    ["position invalide", { position: { lat: 100, lon: 0, mesureeLe: "2026-12-04T09:00:00Z" } }],
    ["batterie au-delà de 1", { batterie: { niveau: 1.2 } }],
    ["batterie texte", { batterie: "pleine" }],
    ["charge non booléenne", { batterie: { niveau: 0.5, enCharge: "oui" } }],
    ["activité sans booléen", { activite: { mouvement: "oui" } }],
    ["intensité négative", { activite: { mouvement: true, intensiteMax: -2 } }],
  ])("refuse l'id d'un battement invalide : %s", (_, defaut) => {
    expect(validerRequeteBattement({ battements: [{ ...battement, ...defaut }] }, RECU)).toEqual({ valides: [], refuses: [ID] });
  });
  it("ignore un élément sans id lisible", () => {
    expect(validerRequeteBattement({ battements: [{ ...battement, id: "?" }, "texte"] }, RECU)).toEqual({ valides: [], refuses: [] });
  });
  it.each([
    ["pas un objet", null],
    ["tableau nu", [battement]],
    ["liste absente", {}],
    ["liste vide", { battements: [] }],
    ["liste trop longue", { battements: Array.from({ length: BORNES_ENVOI.battementsParRequete + 1 }, () => battement) }],
  ])("refuse l'enveloppe : %s", (_, corps) => {
    expect(validerRequeteBattement(corps, RECU)).toBeNull();
  });
});

describe("validerRequeteEvenement", () => {
  it("valide un SOS avec position", () => {
    expect(validerRequeteEvenement({ evenements: [{ ...evenement, position }] }, RECU)?.valides).toEqual([
      { id: ID, type: "sos", date: "2026-12-04T09:59:00.000Z", position: { ...position, mesureeLe: "2026-12-04T09:58:00.000Z" }, jusqua: null, cible: null },
    ]);
  });
  it("garde la fin d'une pause dans le futur, sans la ramener à l'heure de réception", () => {
    const pause = validerEvenement({ ...evenement, type: "pause", jusqua: "2026-12-04T21:59:00Z" }, RECU);
    expect(pause?.jusqua).toBe("2026-12-04T21:59:00.000Z");
  });
  it("accepte 12 h de pause depuis un téléphone dont l'horloge avance", () => {
    const pause = validerEvenement({ ...evenement, type: "pause", date: "2026-12-04T10:20:00Z", jusqua: "2026-12-04T22:20:00Z" }, RECU);
    expect(pause).toMatchObject({ date: RECU.toISOString(), jusqua: "2026-12-04T22:00:00.000Z" });
  });
  it("garde la cible d'une annulation de SOS, ou null pour tous", () => {
    expect(validerEvenement({ ...evenement, type: "sos_annule", cible: ID }, RECU)?.cible).toBe(ID);
    expect(validerEvenement({ ...evenement, type: "sos_annule" }, RECU)?.cible).toBeNull();
  });
  it("ignore jusqua et cible hors pause et annulation", () => {
    expect(validerEvenement({ ...evenement, type: "checkin", jusqua: "2026-12-04T11:00:00Z", cible: ID }, RECU)).toMatchObject({ jusqua: null, cible: null });
  });
  it.each([
    ["type inconnu", { type: "fete" }],
    ["date illisible", { date: "demain" }],
    ["position invalide", { position: { lat: 0 } }],
    ["pause sans fin", { type: "pause" }],
    ["pause qui finit avant de commencer", { type: "pause", jusqua: "2026-12-04T09:00:00Z" }],
    ["pause de plus de 12 h", { type: "pause", jusqua: "2026-12-04T22:00:00Z" }],
    ["cible illisible", { type: "sos_annule", cible: "?" }],
  ])("refuse l'id d'un événement invalide : %s", (_, defaut) => {
    expect(validerRequeteEvenement({ evenements: [{ ...evenement, ...defaut }] }, RECU)).toEqual({ valides: [], refuses: [ID] });
  });
  it("refuse une enveloppe trop longue et un élément qui n'est pas un objet", () => {
    expect(validerRequeteEvenement({ evenements: Array.from({ length: BORNES_ENVOI.evenementsParRequete + 1 }, () => evenement) }, RECU)).toBeNull();
    expect(validerEvenement("sos", RECU)).toBeNull();
  });
});

describe("contacts d'urgence", () => {
  it("valide et nettoie la liste complète, vide comprise", () => {
    expect(validerContacts({ contacts: [{ nom: "  Léa ", telephone: " +264 81 123 4567 " }] })).toEqual([{ nom: "Léa", telephone: "+264 81 123 4567" }]);
    expect(validerContacts({ contacts: [] })).toEqual([]);
  });
  it.each([
    ["pas un objet", "Léa"],
    ["liste absente", {}],
    ["trop de contacts", { contacts: Array.from({ length: 11 }, () => ({ nom: "A", telephone: "0612345678" })) }],
    ["nom vide", { contacts: [{ nom: " ", telephone: "0612345678" }] }],
    ["nom trop long", { contacts: [{ nom: "x".repeat(61), telephone: "0612345678" }] }],
    ["téléphone sans chiffres", { contacts: [{ nom: "Léa", telephone: "maman" }] }],
    ["champ manquant", { contacts: [{ nom: "Léa" }] }],
  ])("refuse : %s", (_, corps) => {
    expect(validerContacts(corps)).toBeNull();
  });
  it("demande au moins 6 chiffres et au plus 30 caractères", () => {
    expect(telephoneValide("06 12 34")).toBe(true);
    expect(telephoneValide("12345")).toBe(false);
    expect(telephoneValide("1".repeat(31))).toBe(false);
  });
});

describe("opérateur et clé de constat", () => {
  it("accepte un nom d'opérateur nettoyé, refuse le vide, le trop long et le non-texte", () => {
    expect(validerOperateur("  Buzz ")).toBe("Buzz");
    expect(validerOperateur("   ")).toBeNull();
    expect(validerOperateur("x".repeat(41))).toBeNull();
    expect(validerOperateur(7)).toBeNull();
  });
  it.each(["sos:12", "inactivite:2026-12-03T21:55:00.000Z", "aucun:donnee", "chaleur:2026-12-04", "robot:3"])("accepte %s", (cle) => {
    expect(validerCle(cle)).toBe(cle);
  });
  it.each(["sos", "inconnu:1", "sos:", "sos:<script>", `sos:${"1".repeat(101)}`, 12])("refuse %s", (cle) => {
    expect(validerCle(cle)).toBeNull();
  });
});
