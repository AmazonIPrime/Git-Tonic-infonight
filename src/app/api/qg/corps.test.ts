// @vitest-environment node
import { describe, expect, it } from "vitest";
import { BORNES_ENVOI } from "@/lib/domain/qg-contrat";
import { formeInvalide, lireCorpsJson } from "./corps";

const URL_TEST = "https://app.test/api/qg/battement";
const requete = (corps: string, entetes: Record<string, string> = {}) => new Request(URL_TEST, { method: "POST", body: corps, headers: { "Content-Type": "application/json", ...entetes } });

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

  it("coupe un corps en flux sans Content-Length dès que la borne est dépassée, sans le lire en entier", async () => {
    let envoyes = 0;
    let annule = false;
    const morceau = new TextEncoder().encode("x".repeat(8192));
    const flux = new ReadableStream<Uint8Array>({
      pull(controleur) {
        envoyes += 1;
        controleur.enqueue(morceau);
      },
      cancel() {
        annule = true;
      },
    });
    const r = new Request(URL_TEST, { method: "POST", body: flux, headers: { "Content-Type": "application/json" }, duplex: "half" } as RequestInit);
    expect(r.headers.get("content-length")).toBeNull();
    const lu = await lireCorpsJson(r);
    expect(lu.ok ? "ok" : lu.reponse.status).toBe(413);
    expect(annule).toBe(true);
    expect(envoyes).toBeLessThan(10);
  });

  it("lit un corps en flux sans Content-Length, caractères accentués coupés entre deux morceaux compris", async () => {
    const octets = new TextEncoder().encode('{"a":"é"}');
    const flux = new ReadableStream<Uint8Array>({
      start(controleur) {
        controleur.enqueue(octets.slice(0, 7));
        controleur.enqueue(octets.slice(7));
        controleur.close();
      },
    });
    const r = new Request(URL_TEST, { method: "POST", body: flux, headers: { "Content-Type": "application/json" }, duplex: "half" } as RequestInit);
    expect(await lireCorpsJson(r)).toEqual({ ok: true, corps: { a: "é" } });
  });

  it("refuse en 415 un Content-Type autre que application/json (POST simple d'un site tiers), accepte le charset", async () => {
    expect(await statut("{}", { "Content-Type": "text/plain" })).toBe(415);
    expect(await statut("{}", { "Content-Type": "application/x-www-form-urlencoded" })).toBe(415);
    expect(await statut("{}", { "Content-Type": "Application/JSON; charset=utf-8" })).toBe("ok");
    const sans = new Request(URL_TEST, { method: "POST", body: "{}" });
    const lu = await lireCorpsJson(new Request(URL_TEST, { method: "POST", headers: { "Content-Type": "" }, body: "{}" }));
    expect(lu.ok).toBe(false);
    expect((await lireCorpsJson(sans)).ok).toBe(false);
  });

  it("refuse en 403 une autre origine, accepte la sienne (URL, Host, relais x-forwarded-host) et l'absence d'Origin", async () => {
    expect(await statut("{}", { Origin: "https://pirate.test" })).toBe(403);
    expect(await statut("{}", { Origin: "pas une url" })).toBe(403);
    expect(await statut("{}", { "Sec-Fetch-Site": "cross-site" })).toBe(403);
    expect(await statut("{}", { Origin: "https://app.test" })).toBe("ok");
    expect(await statut("{}", { Origin: "https://ndi.exemple", "x-forwarded-host": "ndi.exemple" })).toBe("ok");
    expect(await statut("{}", { Origin: "https://ndi.exemple", host: "ndi.exemple" })).toBe("ok");
    expect(await statut("{}", { "Sec-Fetch-Site": "same-origin" })).toBe("ok");
  });

  it("lit un corps vide comme un JSON illisible", async () => {
    const r = new Request(URL_TEST, { method: "POST", headers: { "Content-Type": "application/json" } });
    expect((await lireCorpsJson(r)).ok).toBe(false);
  });
});
