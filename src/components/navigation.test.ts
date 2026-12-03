import { describe, expect, it } from "vitest";
import { ACCUEIL, CHANTIERS, chantierCourant, entreeCourante } from "./navigation";

describe("entreeCourante", () => {
  it("reconnaît l'accueil, une route et une sous-route", () => {
    expect(entreeCourante("/")).toBe(ACCUEIL);
    expect(entreeCourante("/trajet").titre).toBe("Planifier un trajet");
    expect(entreeCourante("/protocoles/12").titre).toBe("Protocoles et tâches");
  });

  it("ne confond pas une route avec un préfixe", () => {
    expect(entreeCourante("/trajets")).toBe(ACCUEIL);
  });

  it("ne trouve aucun chantier à l'accueil ni sur une page inconnue", () => {
    expect(chantierCourant("/")).toBeUndefined();
    expect(chantierCourant("/nimporte-quoi")).toBeUndefined();
    expect(chantierCourant("/qg")?.href).toBe("/qg");
  });
});

describe("entrées de navigation", () => {
  it("ont toutes un résumé court", () => {
    for (const e of [ACCUEIL, ...CHANTIERS]) expect(e.resume.length).toBeLessThanOrEqual(40);
  });
});
