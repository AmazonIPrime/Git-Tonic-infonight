import { describe, expect, it } from "vitest";
import { suivreItineraire, type EtatSuivi } from "@/lib/domain/navigation";
import type { PointGps } from "@/lib/domain/trajet";
import { premiereRestante, prendreEnCompte, suivreEtapes, type EtapesAtteintes } from "./etapes-atteintes";

/** Point décalé de `est` et `nord` mètres (données de test). */
const O = { lat: 45, lon: 6 };
const decale = (est: number, nord: number): PointGps => ({ lat: O.lat + nord / 111_195, lon: O.lon + est / (111_195 * Math.cos((O.lat * Math.PI) / 180)) });

/** 2 km vers l'est ; étapes à 500 m et à 1 500 m, la seconde à 60 m au nord du chemin (OSRM la rejoint par le chemin). */
const ROUTE = Array.from({ length: 21 }, (_, i) => decale(i * 100, 0));
const ETAPES = [decale(500, 0), decale(1500, 60)];

function releve(e: EtapesAtteintes, position: PointGps, o: { surRoute?: boolean; prochaine?: number | null; precisionM?: number | null } = {}) {
  const suivi: EtatSuivi = suivreItineraire(ROUTE, position);
  return prendreEnCompte(e, { suivi, position, surRoute: o.surRoute ?? true, prochaine: o.prochaine ?? null, precisionM: o.precisionM ?? 8 });
}

describe("étapes atteintes en navigation", () => {
  it("aucune étape n'est passée avant le premier relevé", () => {
    const e = suivreEtapes(ROUTE, ETAPES);
    expect(premiereRestante(e)).toBe(0);
    expect(e.surLaRoute[1].lat).toBeCloseTo(O.lat, 4);
  });

  it("une étape n'est passée qu'une fois approchée ET dépassée sur la route", () => {
    let e = suivreEtapes(ROUTE, ETAPES);
    // Sur la route, après la 1re étape, mais sans être passé près d'elle (premier relevé déjà loin) : elle reste à faire.
    e = releve(e, decale(800, 0), { prochaine: 1 });
    expect(premiereRestante(e)).toBe(0);
    e = releve(e, decale(510, 5), { prochaine: 1 });
    expect(premiereRestante(e)).toBe(1);
    // La 2e, à l'écart du chemin : passer au point où la route la rejoint suffit.
    e = releve(e, decale(1510, 0), { prochaine: null });
    expect(premiereRestante(e)).toBe(2);
  });

  it("hors itinéraire, rien n'avance, même si la position projetée saute au bout de la route", () => {
    let e = suivreEtapes(ROUTE, ETAPES);
    e = releve(e, decale(10, 0), { prochaine: 0 });
    e = releve(e, decale(1990, 80), { surRoute: false, prochaine: null });
    expect(e.depasseesSurRoute).toBe(0);
    expect(premiereRestante(e)).toBe(0);
  });

  it("revenir en arrière sur la route ne rend pas à faire une étape passée", () => {
    let e = suivreEtapes(ROUTE, ETAPES);
    e = releve(e, decale(500, 0), { prochaine: 1 });
    e = releve(e, decale(300, 0), { prochaine: 0 });
    expect(premiereRestante(e)).toBe(1);
  });

  it("élargit le rayon d'approche à la précision fiable, jamais à celle d'une antenne", () => {
    let e = suivreEtapes(ROUTE, ETAPES);
    e = releve(e, decale(560, 0), { prochaine: 1, precisionM: 70 });
    expect(premiereRestante(e)).toBe(1);
    let antenne = suivreEtapes(ROUTE, ETAPES);
    antenne = releve(antenne, decale(560, 0), { prochaine: 1, precisionM: 800 });
    antenne = releve(antenne, decale(560, 0), { prochaine: 1, precisionM: null });
    expect(premiereRestante(antenne)).toBe(0);
  });

  it("ne compte pas deux fois le même état de suivi, et vit sans route", () => {
    const e = suivreEtapes(ROUTE, ETAPES);
    const suivi = suivreItineraire(ROUTE, decale(510, 0));
    const une = prendreEnCompte(e, { suivi, position: decale(510, 0), surRoute: true, prochaine: 1, precisionM: 5 });
    expect(prendreEnCompte(une, { suivi, position: decale(1500, 60), surRoute: true, prochaine: null, precisionM: 5 })).toBe(une);
    expect(suivreEtapes([], ETAPES).surLaRoute).toBe(ETAPES);
    // Tracé recalculé : l'état lu sur l'ancien tracé (ses index ne valent plus) est ignoré.
    const recalcule = suivreEtapes(ROUTE, ETAPES, suivi);
    expect(prendreEnCompte(recalcule, { suivi, position: decale(510, 0), surRoute: true, prochaine: 2, precisionM: 5 })).toBe(recalcule);
    expect(premiereRestante(suivreEtapes(ROUTE, []))).toBe(0);
  });
});
