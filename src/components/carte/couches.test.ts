import { describe, expect, it } from "vitest";
import { pointMeteo } from "@/test/meteo-carte";
import { COUCHES, detailPoint, etiquette, FONDS } from "./couches";

describe("fonds de carte", () => {
  it("propose le plan et le satellite", () => {
    expect(Object.values(FONDS).map((f) => f.nom)).toEqual(["Plan", "Satellite"]);
  });
});

const N = "\u00A0";

describe("etiquette", () => {
  const p = pointMeteo(0, 0, { temperature: 41.6, ressenti: 43.2, vent: 64, direction: 90, humidite: 12.4, uv: 11.2, precipitation: 0.4 });

  it("habille chaque couche avec la valeur réelle, l'unité accolée par une espace insécable, et le ton de son niveau", () => {
    const textes = COUCHES.map((c) => etiquette(p, c.id)?.texte ?? null);
    expect(textes).toEqual(["42°", "43°", `64${N}km/h`, `12${N}%`, `UV${N}11`, `0,4${N}mm`, null]);
    expect(etiquette(p, "temperature")).toMatchObject({ ton: 2 });
    expect(etiquette(pointMeteo(0, 0, { temperature: 30, ressenti: 29 }), "ressenti")).toMatchObject({ ton: 1 });
    expect(etiquette(pointMeteo(0, 0, { temperature: 20, ressenti: 19 }), "temperature")).toMatchObject({ ton: 0 });
    expect(etiquette(p, "uv")).toMatchObject({ ton: 2 });
    expect(etiquette(pointMeteo(0, 0, { uv: 6 }), "uv")).toMatchObject({ ton: 1 });
  });

  it("donne la priorité aux mailles les plus chaudes", () => {
    const chaud = etiquette(p, "temperature");
    const doux = etiquette(pointMeteo(0, 0, { temperature: 20, ressenti: 19 }), "temperature");
    expect(chaud?.priorite).toBeGreaterThan(doux?.priorite ?? Infinity);
  });

  it("oriente la flèche du vent là où il souffle", () => {
    expect(etiquette(p, "vent")).toMatchObject({ rotation: 270, ton: 2 });
    expect(etiquette(pointMeteo(0, 0, { direction: 270, vent: 10 }), "vent")).toMatchObject({ rotation: 90, ton: 0 });
  });

  it("n'étiquette ni un UV nul (la nuit) ni l'absence de pluie", () => {
    expect(etiquette(pointMeteo(0, 0, { uv: 0.2 }), "uv")).toBeNull();
    expect(etiquette(pointMeteo(0, 0, { precipitation: 0 }), "precipitation")).toBeNull();
  });
});

describe("detailPoint", () => {
  it("donne le danger d'abord puis les valeurs avec leurs unités insécables", () => {
    const lignes = detailPoint(pointMeteo(0, 0, { temperature: 41.5, vent: 55, direction: 225 }));
    expect(lignes[0]).toEqual({ libelle: "Chaleur", valeur: "danger" });
    expect(lignes.find((l) => l.libelle === "Température")?.valeur).toBe(`41,5${N}°C`);
    expect(lignes.find((l) => l.libelle === "Vent")?.valeur).toBe(`55${N}km/h du SO, force 7`);
    expect(lignes.find((l) => l.libelle === "UV")?.valeur).toBe("9 (très élevé)");
    expect(lignes.find((l) => l.libelle === "Pluie")).toBeUndefined();
    expect(lignes.at(-1)?.valeur).toMatch(/^\d{2}:\d{2}$/);
  });

  it("dit « nuit » pour l'UV et montre la pluie quand il pleut", () => {
    const lignes = detailPoint(pointMeteo(0, 0, { precipitation: 1.2 }), true);
    expect(lignes.find((l) => l.libelle === "UV")?.valeur).toBe("— nuit");
    expect(lignes.find((l) => l.libelle === "Pluie")?.valeur).toBe(`1,2${N}mm`);
  });
});
