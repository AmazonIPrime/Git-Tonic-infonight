// @vitest-environment node
import { connection } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { attendreRecalculChaleur, viderCacheChaleur } from "@/lib/data/qg-etat";
import { fermerDb } from "@/lib/db/connexion";
import { GET } from "./route";

vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), connection: vi.fn() }));
vi.mock("@/lib/data/sante", async (original) => ({ ...(await original<typeof import("@/lib/data/sante")>()), obtenirConditions: vi.fn().mockResolvedValue(null) }));

describe("GET /api/qg/etat", () => {
  beforeEach(() => {
    process.env.DB_PATH = ":memory:";
    viderCacheChaleur();
  });
  afterEach(async () => {
    await attendreRecalculChaleur();
    fermerDb();
    delete process.env.DB_PATH;
  });

  it("renvoie l'état consolidé, jamais mis en cache, après connection()", async () => {
    const r = await GET();
    expect(connection).toHaveBeenCalled();
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(await r.json()).toMatchObject({ statut: "surveiller", constats: [{ cle: "aucun:donnee" }] });
  });
});
