// @vitest-environment node
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ajouterLieu, enregistrerTrajet } from "@/lib/data/trajet";
import { fermerDb } from "@/lib/db/connexion";
import { ContenuCarte, lireIdTrajet } from "./contenu";
import type { ProprietesEcranCarte } from "./ecran";

vi.mock("next/server", () => ({ connection: vi.fn().mockResolvedValue(undefined) }));
vi.mock("./ecran", () => ({ EcranCarte: () => null }));

async function proprietes(params: Record<string, string | string[]>) {
  const element = (await ContenuCarte({ searchParams: Promise.resolve(params) })) as ReactElement<ProprietesEcranCarte>;
  return element.props;
}

describe("ContenuCarte", () => {
  beforeEach(() => {
    process.env.DB_PATH = ":memory:";
  });
  afterEach(() => fermerDb());

  it("charge le trajet demandé avec son résumé, et tous les tracés et lieux enregistrés", async () => {
    ajouterLieu({ nom: "Camp", type: "camp", lat: -24.7, lon: 15.3 });
    const id = enregistrerTrajet("Dune 45", [
      { lat: -24.7, lon: 15.3, altitude: 600 },
      { lat: -24.75, lon: 15.35, altitude: 650 },
    ]);
    const p = await proprietes({ trajet: String(id) });
    expect(p.trajet).toMatchObject({ id, nom: "Dune 45", points: [{ lat: -24.7, lon: 15.3 }, { lat: -24.75, lon: 15.35 }] });
    expect(p.trajet?.resume.deniveleMonteeM).toBe(50);
    expect(p.trajet?.etapes).toEqual([]);
    expect(p.trajet?.resume.distanceM).toBeGreaterThan(7000);
    expect(p.trajetInconnu).toBe(false);
    expect(p.lieux).toHaveLength(1);
    expect(p.traces).toHaveLength(1);
    expect(p).toMatchObject({ chercher: false, vers: null });
  });

  it("recharge les étapes enregistrées avec le trajet, dans l'ordre", async () => {
    const etapes = [
      { id: "-24.72,15.32", lat: -24.72, lon: 15.32, nom: "Puits" },
      { id: "-24.74,15.34", lat: -24.74, lon: 15.34, nom: "Col" },
    ];
    const id = enregistrerTrajet(
      "Par le puits",
      [
        { lat: -24.7, lon: 15.3, altitude: 600 },
        { lat: -24.75, lon: 15.35, altitude: 650 },
      ],
      etapes,
    );
    const p = await proprietes({ trajet: String(id) });
    expect(p.trajet?.etapes.map((e) => e.nom)).toEqual(["Puits", "Col"]);
  });

  it("signale un trajet inconnu et lit la recherche et l'arrivée demandées", async () => {
    const p = await proprietes({ trajet: "999", chercher: "1", vers: ["-24.73,15.29", "0,0"] });
    expect(p).toMatchObject({ trajet: null, trajetInconnu: true, chercher: true, vers: { lat: -24.73, lon: 15.29 } });
  });

  it("ignore des paramètres invalides", async () => {
    const p = await proprietes({ trajet: "abc", vers: "nord" });
    expect(p).toMatchObject({ trajet: null, trajetInconnu: false, vers: null });
  });
});

describe("lireIdTrajet", () => {
  it("accepte un entier positif seulement", () => {
    expect(lireIdTrajet("12")).toBe(12);
    expect(lireIdTrajet(undefined)).toBeNull();
    expect(lireIdTrajet("0")).toBeNull();
    expect(lireIdTrajet("1.5")).toBeNull();
  });
});
