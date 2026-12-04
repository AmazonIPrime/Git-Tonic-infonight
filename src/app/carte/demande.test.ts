import { afterEach, describe, expect, it, vi } from "vitest";
import { creerEtape, type Etape } from "@/lib/domain/etapes";
import { demanderItineraire } from "./demande";

const de = { lat: -24.7, lon: 15.3 };
const a = { lat: -24.8, lon: 15.4 };
const resume = { distanceM: 12_400, deniveleMonteeM: 120, deniveleDescenteM: 80, dureeH: 3.17, altitudesIncompletes: false };
const reponse = { itineraire: { mode: "pied", points: [de, a], source: "OSRM" }, resume };

function etape(lat: number, lon: number, nom: string): Etape {
  const r = creerEtape({ lat, lon, nom });
  if (!r.ok) throw new Error("étape de test invalide");
  return r.etape;
}

afterEach(() => vi.unstubAllGlobals());

describe("demanderItineraire", () => {
  it("demande l'itinéraire par les étapes et rend les étapes suivies", async () => {
    const appel = vi.fn().mockResolvedValue(Response.json(reponse));
    vi.stubGlobal("fetch", appel);
    const puits = etape(-24.75, 15.35, "Puits");
    const r = await demanderItineraire(de, a, [puits]);
    expect(r).toMatchObject({ itineraire: { mode: "pied" }, etapes: [puits], troncons: [], manoeuvres: [] });
    expect(new URL(String(appel.mock.calls[0][0]), "https://x").searchParams.get("etapes")).toBe("-24.750000,15.350000,Puits");
  });

  it("écarte, comme le serveur, une étape déjà atteinte (sur le départ)", async () => {
    const appel = vi.fn().mockResolvedValue(Response.json(reponse));
    vi.stubGlobal("fetch", appel);
    const r = await demanderItineraire(de, a, [etape(de.lat, de.lon, "Ici")]);
    expect(r).toMatchObject({ etapes: [] });
    expect(String(appel.mock.calls[0][0])).not.toContain("etapes=");
  });

  it.each([
    [new Response("", { status: 400 }), "Départ ou arrivée invalide."],
    [Response.json({ erreur: "x" }, { status: 502 }), "Itinéraire indisponible pour le moment. Réessaie dans un instant."],
    [Response.json({ itineraire: null }), "Itinéraire indisponible pour le moment. Réessaie dans un instant."],
  ])("donne un message clair, jamais de tracé inventé", async (r, message) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(r));
    expect(await demanderItineraire(de, a)).toBe(message);
  });

  it("prévient quand le réseau manque", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("réseau")));
    expect(await demanderItineraire(de, a)).toBe("Pas de réseau : itinéraire impossible à calculer.");
  });
});
