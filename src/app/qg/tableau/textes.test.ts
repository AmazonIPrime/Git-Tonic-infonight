import { describe, expect, it } from "vitest";
import { entreeDeTest } from "./etat-de-test";
import { compter, decrireTendance, filtrerJournal, ilYA, ilYASecondes, journalVide, texteBatterie, texteEcart, FILTRES_JOURNAL } from "./textes";

describe("textes du QG", () => {
  it("dit depuis combien de temps", () => {
    expect(ilYA(0)).toBe("à l'instant");
    expect(ilYA(12)).toBe("il y a 12 min");
    expect(ilYA(120)).toBe("il y a 2 h");
    expect(ilYA(125)).toBe("il y a 2 h 05");
    expect(ilYASecondes(-3)).toBe("il y a 0 s");
    expect(ilYASecondes(12)).toBe("il y a 12 s");
    expect(ilYASecondes(150)).toBe("il y a 2 min");
  });

  it("accorde au pluriel", () => {
    expect(compter(1, "alerte")).toBe("1 alerte");
    expect(compter(3, "contact")).toBe("3 contacts");
  });

  it("écrit la batterie sans supposer l'état de charge", () => {
    expect(texteBatterie({ niveau: 0.456, enCharge: true })).toBe("46 %, en charge");
    expect(texteBatterie({ niveau: 0.2, enCharge: false })).toBe("20 %, sur batterie");
    expect(texteBatterie({ niveau: 1, enCharge: null })).toBe("100 %");
  });

  it("compare le dernier test à la moyenne de l'explorateur", () => {
    expect(texteEcart({ moyenneMs: null, ecartPourcent: null })).toBeNull();
    expect(texteEcart({ moyenneMs: 380, ecartPourcent: 18 })).toBe("18 % plus lent que sa moyenne de 380 ms");
    expect(texteEcart({ moyenneMs: 380.4, ecartPourcent: -12 }, "ta")).toBe("12 % plus rapide que ta moyenne de 380 ms");
    expect(texteEcart({ moyenneMs: 380, ecartPourcent: 0 }, "ta")).toBe("Identique à ta moyenne de 380 ms");
  });

  it("décrit la courbe de vigilance pour le lecteur d'écran", () => {
    expect(decrireTendance({ serie: [], moyenneMs: null, ecartPourcent: null })).toBe("Aucun test de vigilance enregistré.");
    const un = { date: "2026-12-04T00:00:00.000Z", tempsMedianMs: 320, niveau: "bonne" as const };
    expect(decrireTendance({ serie: [un], moyenneMs: null, ecartPourcent: null })).toBe("Un seul test de vigilance : 320 ms, vigilance bonne.");
    const deux = { date: "2026-12-04T00:30:00.000Z", tempsMedianMs: 640, niveau: "degradee" as const };
    expect(decrireTendance({ serie: [un, deux], moyenneMs: null, ecartPourcent: null })).toBe(
      "2 derniers tests de vigilance, de 320 à 640 ms. Dernier : 640 ms, vigilance dégradée.",
    );
    expect(decrireTendance({ serie: [un, deux], moyenneMs: 320, ecartPourcent: 100 })).toMatch(/Dernier : 640 ms, vigilance dégradée\. 100 % plus lent que sa moyenne de 320 ms\.$/);
  });

  it("filtre le journal par famille, les entrées graves restant dans « Alertes »", () => {
    const journal = [
      entreeDeTest({ id: "sos:1", type: "sos", gravite: "alerte" }),
      entreeDeTest({ id: "checkin:1", type: "checkin" }),
      entreeDeTest({ id: "mouvement:1", type: "mouvement" }),
      entreeDeTest({ id: "test:1", type: "test", gravite: "alerte" }),
      entreeDeTest({ id: "pause:1", type: "pause" }),
      entreeDeTest({ id: "acquittement:1", type: "acquittement" }),
    ];
    const ids = (f: (typeof FILTRES_JOURNAL)[number]) => filtrerJournal(journal, f).map((e) => e.id);
    expect(ids("tout")).toHaveLength(6);
    expect(ids("alertes")).toEqual(["sos:1", "test:1", "acquittement:1"]);
    expect(ids("signes")).toEqual(["checkin:1", "mouvement:1"]);
    expect(ids("vigilance")).toEqual(["test:1"]);
  });

  it("dit honnêtement quand le journal est vide", () => {
    expect(FILTRES_JOURNAL.map(journalVide)).toEqual([
      "Le journal est vide : rien n'a encore été reçu du téléphone de l'explorateur.",
      "Aucune alerte dans le journal.",
      "Aucun « Je vais bien » ni mouvement reçu.",
      "Aucun test de vigilance passé.",
    ]);
  });
});
