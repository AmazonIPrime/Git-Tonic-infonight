// @vitest-environment node
import { describe, expect, it } from "vitest";
import { BORNES_ENVOI } from "@/lib/domain/qg-contrat";
import { formeInvalide, lireCorpsJson } from "./corps";

const URL_TEST = "https://app.test/api/qg/battement";
const requete = (corps: string, entetes: Record<string, string> = {}) => new Request(URL_TEST, { method: "POST", body: corps, headers: entetes });

async function statut(corps: string, entetes?: Record<string, string>): Promise<number | "ok"> {
  const lu = await lireCorpsJson(requete(corps, entetes));
  return lu.ok ? "ok" : lu.reponse.status;
}

describe("lecture du corps d'un envoi du téléphone", () => {
  it("lit un JSON valide", async () => {
    expect(await lireCorpsJson(requete('{"battements":[]}'))).toEqual({ ok: true, corps: { battements: [] } });
  });

  it("refuse en 413 un en-tête Content-Length annoncé trop grand, sans lire le corps", async () => {
    const r = requete("{}", { "content-length": String(BORNES_ENVOI.corpsMaxOctets + 1) });
    expect(r.headers.get("content-length")).toBe(String(BORNES_ENVOI.corpsMaxOctets + 1));
    expect(await statut("{}", { "content-length": String(BORNES_ENVOI.corpsMaxOctets + 1) })).toBe(413);
  });

  it("refuse en 413 un corps réellement trop gros, compté en octets et non en caractères", async () => {
    const accents = "é".repeat(BORNES_ENVOI.corpsMaxOctets / 2);
    expect(accents.length).toBeLessThanOrEqual(BORNES_ENVOI.corpsMaxOctets);
    expect(await statut(JSON.stringify(accents))).toBe(413);
    expect(await statut(JSON.stringify("e".repeat(BORNES_ENVOI.corpsMaxOctets - 2)))).toBe("ok");
  });

  it("refuse en 400 un JSON illisible, avec un message", async () => {
    const lu = await lireCorpsJson(requete("{pas du json"));
    expect(lu.ok).toBe(false);
    if (!lu.ok) expect(await lu.reponse.json()).toEqual({ erreur: "Corps JSON illisible." });
    expect(formeInvalide().status).toBe(400);
  });
});
