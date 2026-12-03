import { describe, expect, it } from "vitest";
import { evaluerPaquetage } from "@/lib/domain/sortie";
import { construirePaquet } from "./paquet";
import { eau, radio } from "./outils-test";

describe("paquet de cartes", () => {
  it("est vide sans équipement ni sortie", () => {
    expect(construirePaquet([], null)).toEqual([]);
  });

  it("propose des contrôles adaptés à chaque équipement", () => {
    const cles = construirePaquet([radio, eau], null).map((c) => c.cle);
    expect(cles).toEqual([
      "presence:radio",
      "fonctionnement:radio",
      "batterie:radio",
      "connectique:radio",
      "presence:gourde",
      "conservation:gourde",
    ]);
  });

  it("indique l'unité saisie dans la consigne", () => {
    const [presenceRadio, , , , presenceEau] = construirePaquet([radio, eau], null);
    expect(presenceRadio.consigne).toContain("1 unité(s)");
    expect(presenceEau.consigne).toContain("2 L");
  });

  it("reprend tous les problèmes calculés par le domaine sortie", () => {
    const sortie = { heures: 10, difficulte: "difficile" } as const;
    const paquet = construirePaquet([radio, eau], sortie);
    const attendus = evaluerPaquetage([radio, eau], 10, "difficile").problemes;
    expect(new Set(paquet.flatMap((c) => c.signalements))).toEqual(new Set(attendus));
    expect(paquet.filter((c) => c.genre === "alerte").map((c) => c.cle)).toEqual([
      "alerte:eau insuffisante",
      "alerte:vivres insuffisants",
      "alerte:aucun équipement de sécurité opérationnel",
    ]);
    expect(paquet.find((c) => c.cle === "batterie:radio")?.signalements[0]).toContain("Radio : batterie");
  });

  it("ne double pas les cartes de deux lignes du même nom", () => {
    expect(construirePaquet([eau, { ...eau, nom: "GOURDE" }], null)).toHaveLength(2);
  });
});
