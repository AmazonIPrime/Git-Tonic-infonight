// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listerLieux, listerTrajets } from "@/lib/data/trajet";
import { fermerDb } from "@/lib/db/connexion";
import { ajouterUnLieu, enregistrer, supprimerUnLieu, supprimerUnTrajet } from "./actions";

vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`redirection ${url}`);
  }),
}));
const altitudes = vi.hoisted(() => vi.fn());
vi.mock("@/lib/data/elevation", () => ({ recupererAltitudes: altitudes }));

function formulaire(champs: Record<string, string>) {
  const f = new FormData();
  for (const [cle, valeur] of Object.entries(champs)) f.set(cle, valeur);
  return f;
}

const POINTS = JSON.stringify([{ lat: -24.7, lon: 15.3 }, { lat: -24.71, lon: 15.31 }]);

describe("actions du trajet", () => {
  beforeEach(() => {
    process.env.DB_PATH = ":memory:";
    altitudes.mockReset();
  });
  afterEach(() => {
    fermerDb();
    delete process.env.DB_PATH;
  });

  it("enregistre le trajet avec les altitudes reçues, null comprises, puis le supprime", async () => {
    altitudes.mockResolvedValue([820, null]);
    await enregistrer(formulaire({ nom: " Dune 45 ", points: POINTS }));
    const [trajet] = listerTrajets();
    expect(trajet.nom).toBe("Dune 45");
    expect(trajet.points.map((p) => p.altitude)).toEqual([820, null]);
    await supprimerUnTrajet(formulaire({ id: "0" }));
    expect(listerTrajets()).toHaveLength(1);
    await supprimerUnTrajet(formulaire({ id: String(trajet.id) }));
    expect(listerTrajets()).toHaveLength(0);
  });

  it("enregistre les étapes envoyées avec le trajet, dans l'ordre", async () => {
    altitudes.mockResolvedValue([null, null]);
    await enregistrer(formulaire({ nom: "Par le puits", points: POINTS, etapes: "-24.705,15.305,Puits%2C%20col|-24.702,15.301,Abri" }));
    const [trajet] = listerTrajets();
    expect(trajet.etapes.map((e) => [e.lat, e.lon, e.nom])).toEqual([
      [-24.705, 15.305, "Puits, col"],
      [-24.702, 15.301, "Abri"],
    ]);
  });

  it("refuse un trajet sans nom ou avec un seul point", async () => {
    await expect(enregistrer(formulaire({ nom: "", points: POINTS }))).rejects.toThrow("redirection /trajet?erreur=trajet");
    await expect(enregistrer(formulaire({ nom: "A", points: "[]" }))).rejects.toThrow("redirection /trajet?erreur=trajet");
    expect(altitudes).not.toHaveBeenCalled();
  });

  it("refuse des étapes invalides plutôt que d'en perdre une", async () => {
    await expect(enregistrer(formulaire({ nom: "A", points: POINTS, etapes: "-24.705,15.305,Puits|95,0,Faux" }))).rejects.toThrow(
      "redirection /trajet?erreur=trajet",
    );
    const avecFichier = formulaire({ nom: "A", points: POINTS });
    avecFichier.set("etapes", new Blob(["x"]));
    await expect(enregistrer(avecFichier)).rejects.toThrow("redirection /trajet?erreur=trajet");
    expect(altitudes).not.toHaveBeenCalled();
    expect(listerTrajets()).toHaveLength(0);
  });

  it("ajoute puis supprime un lieu", async () => {
    await ajouterUnLieu(formulaire({ nom: "Camp", type: "camp", lat: "-24.7", lon: "15.3" }));
    const [camp] = listerLieux();
    expect(camp).toMatchObject({ nom: "Camp", type: "camp", lat: -24.7, lon: 15.3 });
    await supprimerUnLieu(formulaire({ id: String(camp.id) }));
    expect(listerLieux()).toHaveLength(0);
  });

  it.each([
    { nom: "Camp", type: "piscine", lat: "0", lon: "0" },
    { nom: "Camp", type: "camp", lat: "abc", lon: "0" },
    { nom: "", type: "camp", lat: "0", lon: "0" },
  ])("refuse un lieu invalide %o", async (champs) => {
    await expect(ajouterUnLieu(formulaire(champs))).rejects.toThrow("redirection /trajet?erreur=lieu");
    expect(listerLieux()).toHaveLength(0);
  });
});
