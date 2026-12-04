// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fermerDb, getDb } from "@/lib/db/connexion";
import { BORNES_ENVOI } from "@/lib/domain/qg-contrat";
import { POST as postBattement } from "./battement/route";
import { PUT as putContacts } from "./contacts/route";
import { POST as postEvenement } from "./evenement/route";

const envoi = (methode: string, corps: unknown) =>
  new Request("https://app.test/api/qg", {
    method: methode,
    headers: { "Content-Type": "application/json" },
    body: typeof corps === "string" ? corps : JSON.stringify(corps),
  });
const compter = (table: string) => Number(getDb().prepare(`SELECT COUNT(*) AS n FROM ${table}`).get()?.n);
const maintenant = () => new Date().toISOString();

const routes = [
  {
    nom: "POST /api/qg/battement",
    appeler: (corps: unknown) => postBattement(envoi("POST", corps)),
    cle: "battements",
    table: "battements_qg",
    valide: (id: string) => ({ id, mesureLe: maintenant(), raison: "demarrage", position: null, batterie: null, activite: null }),
    invalide: (id: string) => ({ id, mesureLe: maintenant(), raison: "inconnue", position: null, batterie: null, activite: null }),
  },
  {
    nom: "POST /api/qg/evenement",
    appeler: (corps: unknown) => postEvenement(envoi("POST", corps)),
    cle: "evenements",
    table: "evenements_qg",
    valide: (id: string) => ({ id, type: "sos", date: maintenant(), position: null }),
    invalide: (id: string) => ({ id, type: "pause", date: maintenant(), position: null }),
  },
];

describe("routes d'envoi du téléphone", () => {
  beforeEach(() => {
    process.env.DB_PATH = ":memory:";
  });
  afterEach(() => {
    fermerDb();
    delete process.env.DB_PATH;
  });

  describe.each(routes)("$nom", ({ appeler, cle, table, valide, invalide }) => {
    it("accepte les valides (renvoi compris) et refuse les invalides, en 200", async () => {
      const corps = { [cle]: [valide("valide-0001"), invalide("invalide-01"), { id: "?" }] };
      const r = await appeler(corps);
      expect(r.status).toBe(200);
      expect(await r.json()).toEqual({ acceptes: ["valide-0001"], refuses: ["invalide-01"] });
      expect(await (await appeler(corps)).json()).toEqual({ acceptes: ["valide-0001"], refuses: ["invalide-01"] });
      expect(compter(table)).toBe(1);
    });

    it.each([[[]], ["{oups"], [{ autre: [] }]])("refuse en 400 un envoi mal formé (%j)", async (corps) => {
      const r = await appeler(typeof corps === "string" ? corps : { [cle]: corps });
      expect(r.status).toBe(400);
      expect(await r.json()).toHaveProperty("erreur");
      expect(compter(table)).toBe(0);
    });

    it("refuse en 413 un envoi trop gros", async () => {
      const r = await appeler({ [cle]: [valide("valide-0002")], bourrage: "x".repeat(BORNES_ENVOI.corpsMaxOctets) });
      expect(r.status).toBe(413);
      expect(compter(table)).toBe(0);
    });
  });

  describe("PUT /api/qg/contacts", () => {
    it("remplace la liste et répond ok", async () => {
      const r = await putContacts(envoi("PUT", { contacts: [{ nom: "Léa", telephone: "0612345678" }] }));
      expect(r.status).toBe(200);
      expect(await r.json()).toEqual({ ok: true });
      expect(compter("contacts_urgence_qg")).toBe(1);
    });

    it.each([{ contacts: [{ nom: "Léa", telephone: "abc" }] }, "{oups", { contacts: "Léa" }])("refuse en 400 (%j)", async (corps) => {
      expect((await putContacts(envoi("PUT", corps))).status).toBe(400);
    });

    it("refuse en 413 une liste trop grosse", async () => {
      expect((await putContacts(envoi("PUT", { contacts: [], bourrage: "x".repeat(BORNES_ENVOI.corpsMaxOctets) }))).status).toBe(413);
    });
  });
});
