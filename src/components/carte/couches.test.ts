import { describe, expect, it } from "vitest";
import { pointMeteo } from "@/test/meteo-carte";
import { COULEURS_CHALEUR, COUCHES, detailPoint, etiquette, FONDS } from "./couches";

describe("fonds de carte", () => {
  it("cite la source de chaque fond", () => {
    expect(FONDS.plan.attribution).toContain("OpenStreetMap");
    expect(FONDS.satellite.attribution).toContain("Esri");
    expect(FONDS.relief.attribution).toContain("OpenTopoMap");
  });
});

describe("etiquette", () => {
  const p = pointMeteo(0, 0, { temperature: 41.6, ressenti: 43.2, vent: 64, direction: 90, humidite: 12.4, uv: 11.2, precipitation: 0.4 });

  it("habille chaque couche avec la valeur réelle et la couleur de son niveau", () => {
    const textes = COUCHES.map((c) => etiquette(p, c.id)?.texte ?? null);
    expect(textes).toEqual(["42°", "43°", "64 km/h", "12 %", "UV 11", "0,4 mm", null]);
    expect(etiquette(p, "temperature")).toMatchObject({ fond: COULEURS_CHALEUR[3], texteClair: true });
    expect(etiquette(p, "uv")).toMatchObject({ fond: "#6b49c8", texteClair: true });
  });

  it("oriente la flèche du vent là où il souffle", () => {
    expect(etiquette(p, "vent")).toMatchObject({ rotation: 270, fond: "#B4442C" });
    expect(etiquette(pointMeteo(0, 0, { direction: 270, vent: 10 }), "vent")).toMatchObject({ rotation: 90, fond: "#FFFDF8", texteClair: false });
  });

  it("écrit en encre sur le vert de l'UV faible", () => {
    expect(etiquette(pointMeteo(0, 0, { uv: 1 }), "uv")).toMatchObject({ fond: "#4eb400", texteClair: false });
  });

  it("distingue la pluie de l'absence de pluie", () => {
    expect(etiquette(pointMeteo(0, 0, { precipitation: 0 }), "precipitation")?.fond).toBe("#FFFDF8");
    expect(etiquette(p, "precipitation")?.fond).toBe("#D6E4EC");
  });
});

describe("detailPoint", () => {
  it("donne le danger d'abord puis toutes les valeurs avec leurs unités", () => {
    const lignes = detailPoint(pointMeteo(0, 0, { temperature: 41.5, vent: 55, direction: 225 }));
    expect(lignes[0]).toEqual({ libelle: "Chaleur", valeur: "danger" });
    expect(lignes.find((l) => l.libelle === "Vent")?.valeur).toBe("55 km/h du SO (force 7, grand frais)");
    expect(lignes.find((l) => l.libelle === "UV")?.valeur).toBe("9 (très élevé)");
    expect(lignes.find((l) => l.libelle === "Relevé")?.valeur).toMatch(/^\d{2}:\d{2}$/);
  });
});
