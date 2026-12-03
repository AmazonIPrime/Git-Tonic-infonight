import { describe, expect, it, vi } from "vitest";
import type { EquipementEnregistre } from "@/lib/data/sortie";
import * as domaine from "@/lib/domain/sortie";
import { detecterDoublons, lireDecision, MOTIF_MAX, normaliserNom, rejouer, resultat, sansDoublon, totaux } from "./doublons";

function ligne(id: number, champs: Partial<EquipementEnregistre> = {}): EquipementEnregistre {
  return { id, nom: "Gourde", categorie: "eau", quantite: 1.5, operationnel: true, batterie: null, autonomie: null, ...champs };
}

describe("détection des doublons", () => {
  it("compare les noms sans casse, accents ni ponctuation", () => {
    expect(normaliserNom("  Réserve   d'EAU - n°2 ")).toBe("reserve d eau n 2");
  });

  it("groupe par catégorie et nom, garde la ligne la plus ancienne", () => {
    const [anomalie, ...autres] = detecterDoublons([
      ligne(7, { nom: "GOURDE " }),
      ligne(2),
      ligne(3, { categorie: "technique" }),
      ligne(4, { nom: "Gourde 2" }),
    ]);
    expect(autres).toHaveLength(0);
    expect(anomalie.signature).toBe("2-7");
    expect(anomalie.conservee.id).toBe(2);
    expect(anomalie.retirees.map((l) => l.id)).toEqual([7]);
  });

  it("ne confond pas des noms faits uniquement de symboles", () => {
    expect(detecterDoublons([ligne(1, { nom: "+" }), ligne(2, { nom: "-" })])).toEqual([]);
  });
});

describe("rejeu", () => {
  it("donne les totaux calculés par le domaine, hors service exclu", () => {
    const equipements = [
      ligne(1, { quantite: 0.1 }),
      ligne(2, { quantite: 0.7 }),
      ligne(3, { operationnel: false }),
      ligne(4, { nom: "Rations", categorie: "vivres", quantite: 2500 }),
    ];
    expect(totaux(equipements)).toEqual({ eauLitres: 0.8, vivresKcal: 2500 });
    expect(totaux([])).toEqual({ eauLitres: 0, vivresKcal: 0 });
  });

  it("prend les totaux au domaine sans relire le texte de ses messages", () => {
    const calcul = vi.spyOn(domaine, "evaluerPaquetage");
    const equipements = [ligne(1), ligne(2)];
    expect(totaux(equipements).eauLitres).toBe(domaine.total(equipements, "eau"));
    expect(calcul).not.toHaveBeenCalled();
    calcul.mockRestore();
  });

  it("compare le résultat avant et après retrait du doublon", () => {
    const equipements = [ligne(1), ligne(2)];
    const [anomalie] = detecterDoublons(equipements);
    expect(sansDoublon(equipements, anomalie)).toEqual([equipements[0]]);
    const { avant, apres } = rejouer(equipements, anomalie, { heures: 2, difficulte: "facile" });
    expect([avant.eauLitres, apres.eauLitres]).toEqual([3, 1.5]);
    expect(avant.verdict?.problemes).not.toContain("Eau insuffisante : 0 L pour 1.3 L nécessaires.");
    expect(apres.verdict?.pret).toBe(false);
  });

  it("n'invente pas de verdict sans durée ni difficulté", () => {
    expect(resultat([ligne(1)], null).verdict).toBeNull();
  });
});

describe("saisie d'une décision", () => {
  const valide = { signature: "1-2", choix: "corrigee", motif: "  saisi deux fois " };

  it("accepte une décision motivée", () => {
    expect(lireDecision(valide)).toEqual({ signature: "1-2", choix: "corrigee", motif: "saisi deux fois" });
  });

  it("compte un retour à la ligne comme un seul caractère, comme le champ de saisie", () => {
    const motif = "a\r\n".repeat(MOTIF_MAX / 2) + "";
    expect(lireDecision({ ...valide, motif })?.motif.length).toBeLessThanOrEqual(MOTIF_MAX);
    expect(lireDecision({ ...valide, motif: "un\r\ndeux" })?.motif).toBe("un\ndeux");
  });

  it.each([
    { signature: "" },
    { signature: undefined },
    { choix: "effacer" },
    { motif: "   " },
    { motif: undefined },
    { motif: "x".repeat(MOTIF_MAX + 1) },
  ])("refuse %o", (champs) => {
    expect(lireDecision({ ...valide, ...champs })).toBeNull();
  });
});
