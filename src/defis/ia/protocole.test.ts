// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listerEquipements } from "@/lib/data/sortie";
import { fermerDb } from "@/lib/db/connexion";
import { creerProtocole, VERSIONS } from "./protocole";

const contexte = { jeton: "jeton-de-test-assez-long" };
const traiter = creerProtocole(() => true);

function requete(method: string, params?: unknown) {
  return traiter({ jsonrpc: "2.0", id: 1, method, params }, contexte);
}

function appel(name: string, args?: unknown) {
  return requete("tools/call", { name, arguments: args });
}

describe("protocole MCP", () => {
  beforeEach(() => {
    process.env.DB_PATH = ":memory:";
  });
  afterEach(() => {
    fermerDb();
    delete process.env.DB_PATH;
    vi.restoreAllMocks();
  });

  it("négocie la version à l'initialisation", async () => {
    for (const [demandee, obtenue] of [["2025-06-18", "2025-06-18"], ["1999-01-01", VERSIONS[0]]]) {
      expect(await requete("initialize", { protocolVersion: demandee })).toMatchObject({
        id: 1,
        result: { protocolVersion: obtenue, capabilities: { tools: {}, prompts: {} }, serverInfo: { name: "assistant-explorateur" } },
      });
    }
    expect(await requete("initialize")).toMatchObject({ error: { code: -32602 } });
  });

  it("répond au ping et annonce les outils sans leur code", async () => {
    expect(await requete("ping")).toEqual({ jsonrpc: "2.0", id: 1, result: {} });
    const liste = await requete("tools/list");
    const { tools } = (liste as unknown as { result: { tools: Record<string, unknown>[] } }).result;
    expect(tools.map((t) => t.name)).toEqual([
      "lister_equipements",
      "evaluer_paquetage",
      "consulter_meteo",
      "ajouter_equipement",
      "lister_protocoles",
      "consulter_alertes_robots",
      "acquitter_alerte_robot",
      "evaluer_risque_chaleur",
    ]);
    expect(tools[0]).not.toHaveProperty("executer");
  });

  it("appelle un outil et renvoie un résultat structuré", async () => {
    expect(await appel("lister_equipements")).toMatchObject({
      result: { isError: false, structuredContent: { equipements: [] }, content: [{ type: "text" }] },
    });
  });

  it("signale les erreurs de saisie dans le résultat de l'outil", async () => {
    expect(await appel("evaluer_paquetage", { heures: "4" })).toMatchObject({ result: { isError: true } });
    expect(await appel("evaluer_paquetage", { heures: 100, difficulte: "facile" })).toMatchObject({
      result: { isError: true, content: [{ text: expect.stringContaining("Durée refusée") }] },
    });
  });

  it.each([
    ["resources/list", {}, -32601],
    ["toString", {}, -32601],
    ["tools/call", { name: "supprimer_tout" }, -32602],
    ["tools/call", { name: "lister_equipements", arguments: [] }, -32602],
    ["tools/list", "x", -32602],
  ])("rejette %s %o", async (method, params, code) => {
    expect(await requete(method, params)).toMatchObject({ id: 1, error: { code } });
  });

  it("n'exécute rien pour une notification ou une réponse du client", async () => {
    const ajout = { name: "ajouter_equipement", arguments: { nom: "Radio" } };
    expect(await traiter({ jsonrpc: "2.0", method: "tools/call", params: ajout }, contexte)).toBeNull();
    expect(await traiter({ jsonrpc: "2.0", method: "notifications/initialized" }, contexte)).toBeNull();
    expect(await traiter({ jsonrpc: "2.0", id: 4, result: {} }, contexte)).toBeNull();
    expect(await traiter({ jsonrpc: "2.0", id: 4, error: {} }, contexte)).toBeNull();
    expect(listerEquipements()).toEqual([]);
  });

  it.each([null, [{ jsonrpc: "2.0", id: 1, method: "ping" }], { id: 1, method: "ping" }, { jsonrpc: "2.0", id: 1 }, { jsonrpc: "2.0", id: null, method: "ping" }])(
    "rejette le message invalide %o",
    async (message) => {
      expect(await traiter(message, contexte)).toMatchObject({ id: null, error: { code: -32600 } });
    },
  );

  it("limite le débit des appels d'outils", async () => {
    const limite = creerProtocole();
    const message = { jsonrpc: "2.0", id: "a", method: "tools/call", params: { name: "lister_equipements" } };
    for (let i = 0; i < 60; i++) await limite(message, contexte);
    expect(await limite(message, contexte)).toMatchObject({ result: { isError: true } });
  });

  it("ne divulgue pas le détail d'une erreur interne", async () => {
    const journal = vi.spyOn(console, "error").mockImplementation(() => {});
    process.env.DB_PATH = "/dev/null/impossible.db";
    expect(await appel("lister_equipements")).toEqual({
      jsonrpc: "2.0",
      id: 1,
      error: { code: -32603, message: "Erreur interne du serveur." },
    });
    expect(journal).toHaveBeenCalled();
  });
});
