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

  it("ne rend prioritaires que les cartes qui permettent de constater le problème", () => {
    const enPanne = { ...radio, operationnel: false };
    const signalees = construirePaquet([enPanne], { heures: 10, difficulte: "facile" })
      .filter((c) => c.genre !== "alerte" && c.signalements.length > 0)
      .map((c) => [c.cle, c.signalements.length]);
    expect(signalees).toEqual([
      ["fonctionnement:radio", 1],
      ["batterie:radio", 1],
      ["connectique:radio", 1],
    ]);
  });

  it("ne double pas les cartes de deux lignes du même nom et garde leurs signalements", () => {
    const paquet = construirePaquet([eau, { ...eau, operationnel: false }], { heures: 1, difficulte: "facile" });
    expect(paquet.filter((c) => c.genre !== "alerte")).toHaveLength(2);
    expect(paquet.find((c) => c.cle === "conservation:gourde")?.signalements).toEqual(["Gourde : non opérationnel."]);
  });
});
