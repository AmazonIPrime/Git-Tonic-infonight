// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { TAILLE_MAX_OCTETS } from "@/defis/ia/transport";
import { fermerDb } from "@/lib/db/connexion";
import { DELETE, GET, POST } from "./route";

const JETON = "jeton-de-test-assez-long";
const ping = { jsonrpc: "2.0", id: 1, method: "ping" };

function requete(corps: unknown, entetes: Record<string, string> = {}, method = "POST") {
  return new Request("https://site.test/api/mcp", {
    method,
    headers: { authorization: `Bearer ${JETON}`, "content-type": "application/json; charset=utf-8", ...entetes },
    body: typeof corps === "string" || corps === undefined ? corps : JSON.stringify(corps),
  });
}

describe("/api/mcp", () => {
  beforeEach(() => {
    process.env.MCP_TOKEN = JETON;
    process.env.DB_PATH = ":memory:";
  });
  afterEach(() => {
    fermerDb();
    delete process.env.MCP_TOKEN;
    delete process.env.DB_PATH;
  });

  it("répond en JSON à une requête authentifiée", async () => {
    const reponse = await POST(requete(ping, { "mcp-protocol-version": "2025-06-18" }));
    expect(reponse.status).toBe(200);
    expect(await reponse.json()).toEqual({ jsonrpc: "2.0", id: 1, result: {} });
  });

  it("accepte une notification sans corps de réponse", async () => {
    const reponse = await POST(requete({ jsonrpc: "2.0", method: "notifications/initialized" }));
    expect(reponse.status).toBe(202);
    expect(await reponse.text()).toBe("");
  });

  it("répond 200 avec une erreur JSON-RPC à une méthode inconnue", async () => {
    const reponse = await POST(requete({ ...ping, method: "inconnue" }));
    expect(reponse.status).toBe(200);
    expect(await reponse.json()).toMatchObject({ error: { code: -32601 } });
  });

  it.each([
    ["sans jeton", ping, { authorization: "" }, 401],
    ["avec un mauvais jeton", ping, { authorization: "Bearer mauvais-jeton-mais-long" }, 401],
    ["depuis une origine non déclarée", ping, { origin: "https://ailleurs.test" }, 403],
    ["avec une version inconnue", ping, { "mcp-protocol-version": "2026-07-28" }, 400],
    ["avec un autre type de contenu", ping, { "content-type": "text/plain" }, 415],
    ["trop volumineuse", "x".repeat(TAILLE_MAX_OCTETS + 1), {}, 413],
    ["illisible", "{", {}, 400],
    ["vide", undefined, {}, 400],
    ["en lot", [ping], {}, 400],
  ])("refuse une requête %s", async (_cas, corps, entetes, statut) => {
    const reponse = await POST(requete(corps, entetes));
    expect(reponse.status).toBe(statut);
    expect(await reponse.json()).toHaveProperty("error.message");
  });

  it("refuse tout quand MCP_TOKEN n'est pas configuré", async () => {
    delete process.env.MCP_TOKEN;
    for (const reponse of [await POST(requete(ping, { authorization: "Bearer " })), GET(requete(undefined, {}, "GET"))]) {
      expect(reponse.status).toBe(503);
    }
  });

  it("ne propose ni flux GET ni session à supprimer, après authentification", () => {
    for (const [traiter, method] of [[GET, "GET"], [DELETE, "DELETE"]] as const) {
      const reponse = traiter(requete(undefined, {}, method));
      expect(reponse.status).toBe(405);
      expect(reponse.headers.get("allow")).toBe("POST");
      const anonyme = traiter(requete(undefined, { authorization: "" }, method));
      expect(anonyme.status).toBe(401);
      expect(anonyme.headers.get("www-authenticate")).toBe("Bearer");
    }
  });
});
