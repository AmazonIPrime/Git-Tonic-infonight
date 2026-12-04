import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EtatPosition } from "@/components/carte/position";
import type { PointGps } from "@/lib/domain/trajet";
import { useNavigation, type OptionsNavigation } from "./use-navigation";

/** GPS factice piloté par le test (le vrai hook suit navigator.geolocation). */
const gps = vi.hoisted(() => ({
  etat: { position: null, precisionM: null, mesureeLe: null, erreur: null, enCours: false } as EtatPosition,
  actif: [] as boolean[],
}));
vi.mock("@/components/carte/position", () => ({
  useSuiviPosition: (actif: boolean) => {
    gps.actif.push(actif);
    return { ...gps.etat, relancer: vi.fn() };
  },
}));

const O = { lat: -24.7, lon: 15.3 };
const decale = (est: number, nord: number): PointGps => ({ lat: O.lat + nord / 111_195, lon: O.lon + est / (111_195 * Math.cos((O.lat * Math.PI) / 180)) });
const ROUTE = Array.from({ length: 21 }, (_, i) => decale(i * 100, 0));
const ETAPES = [{ ...decale(1000, 0), nom: "Puits" }];

function releve(est: number, nord: number, s: number) {
  gps.etat = { position: decale(est, nord), precisionM: 5, mesureeLe: new Date(2026, 11, 4, 14, 0, s), erreur: null, enCours: false };
}

const options = (o: Partial<OptionsNavigation> = {}): OptionsNavigation => ({ route: ROUTE, etapes: ETAPES, vitesseTheoriqueMs: 1, nomArrivee: "Sesriem", actif: true, ...o });

const vibrate = vi.fn();

beforeEach(() => {
  gps.etat = { position: null, precisionM: null, mesureeLe: null, erreur: null, enCours: true };
  gps.actif = [];
  vibrate.mockReset();
  Object.defineProperty(navigator, "vibrate", { configurable: true, value: vibrate });
});
afterEach(() => {
  Reflect.deleteProperty(navigator, "vibrate");
});

describe("useNavigation", () => {
  it("attend un premier relevé réel sans rien inventer", () => {
    const { result } = renderHook(() => useNavigation(options()));
    expect(result.current.vue).toMatchObject({ statut: "attente", instruction: null, estimation: null, distanceRestanteM: null, annonce: "" });
    expect(result.current.suivi).toBeNull();
    expect(gps.actif.at(-1)).toBe(true);
  });

  it("guide vers la prochaine étape avec un cap, la durée et l'heure d'arrivée", () => {
    releve(200, 0, 0);
    const { result } = renderHook(() => useNavigation(options()));
    const v = result.current.vue;
    expect(v.statut).toBe("en-route");
    expect(v.nomCible).toBe("Puits");
    expect(result.current.prochaine).toMatchObject({ index: 0, etape: { nom: "Puits" } });
    expect(v.numeroAnnonce).toBe(0);
    expect(v.instruction).toMatchObject({ genre: "cap", texte: "Cap 90° est" });
    expect(v.instruction?.distanceM).toBeCloseTo(800, -1);
    // Sans boussole : flèche orientée nord en haut, pas de consigne relative.
    expect(v.repereFleche).toBe("nord");
    expect(v.angleFleche).toBeCloseTo(90, 0);
    expect(v.consigne).toBeNull();
    expect(v.distanceRestanteM).toBeCloseTo(1800, -1);
    expect(v.progression).toBeCloseTo(0.1, 2);
    // Vitesse théorique 1 m/s : 1 800 s, arrivée à 14 h 30.
    expect(v.estimation).toMatchObject({ source: "theorique" });
    expect(v.estimation?.heure.getMinutes()).toBe(30);
  });

  it("donne la direction relative quand le cap est connu (déplacement GPS)", () => {
    releve(200, 0, 0);
    const { result, rerender } = renderHook(() => useNavigation(options()));
    releve(230, 0, 10);
    rerender();
    const v = result.current.vue;
    expect(v.sourceCap).toBe("gps");
    expect(v.repereFleche).toBe("telephone");
    expect(v.consigne).toBe("tout droit");
    expect(v.angleFleche).toBeCloseTo(0, 0);
    expect(v.estimation?.source).toBe("mesuree");
  });

  it("vise l'arrivée après la dernière étape", () => {
    releve(1500, 0, 0);
    const { result } = renderHook(() => useNavigation(options({ etapes: undefined, nomArrivee: undefined })));
    expect(result.current.vue.nomCible).toBeNull();
    expect(result.current.vue.instruction?.distanceM).toBeCloseTo(500, -1);
  });

  it("signale la sortie de l'itinéraire une seule fois, en vibrant et en l'annonçant", () => {
    releve(100, 0, 0);
    const { result, rerender } = renderHook(() => useNavigation(options()));
    releve(150, 80, 10);
    rerender();
    expect(result.current.vue.statut).toBe("hors-itineraire");
    expect(result.current.vue.ecartM).toBeCloseTo(80, 0);
    expect(result.current.vue.annonce).toMatch(/^Hors itinéraire/);
    expect(result.current.vue.numeroAnnonce).toBe(1);
    expect(vibrate).toHaveBeenCalledTimes(1);
    releve(160, 85, 20);
    rerender();
    rerender();
    expect(vibrate).toHaveBeenCalledTimes(1);
  });

  it("annonce l'arrivée", () => {
    releve(1990, 0, 0);
    const { result } = renderHook(() => useNavigation(options()));
    expect(result.current.vue.statut).toBe("arrive");
    expect(result.current.vue.annonce).toBe("Tu es arrivé : Sesriem.");
    expect(vibrate).toHaveBeenCalledWith([300, 120, 300]);
  });

  it("repart de zéro sur une route recalculée, mais pas sur un tableau recréé à l'identique", () => {
    releve(1990, 0, 0);
    const { result, rerender } = renderHook((o: OptionsNavigation) => useNavigation(o), { initialProps: options() });
    expect(result.current.vue.statut).toBe("arrive");
    rerender(options({ route: [...ROUTE], etapes: [...ETAPES] }));
    expect(result.current.vue.statut).toBe("arrive");
    const nouvelle = Array.from({ length: 31 }, (_, i) => decale(i * 100, 0));
    rerender(options({ route: nouvelle }));
    expect(result.current.vue.statut).toBe("en-route");
    expect(result.current.vue.distanceRestanteM).toBeCloseTo(1010, -1);
  });

  it("s'arrête et oublie la progression quand la navigation est quittée", () => {
    releve(1990, 0, 0);
    const { result, rerender } = renderHook((o: OptionsNavigation) => useNavigation(o), { initialProps: options() });
    rerender(options({ actif: false }));
    expect(result.current.vue.statut).toBe("attente");
    expect(gps.actif.at(-1)).toBe(false);
    expect(vibrate).toHaveBeenCalledTimes(1);
  });

  it("à la reprise, attend un relevé neuf au lieu de guider depuis l'ancienne position", () => {
    // useSuiviPosition garde son dernier relevé quand on coupe le suivi : à la reprise, il est périmé.
    releve(200, 0, 0);
    const { result, rerender } = renderHook((o: OptionsNavigation) => useNavigation(o), { initialProps: options() });
    expect(result.current.vue.statut).toBe("en-route");
    rerender(options({ actif: false }));
    rerender(options());
    expect(result.current.vue).toMatchObject({ statut: "attente", estimation: null });
    releve(1990, 0, 600);
    rerender(options());
    expect(result.current.vue.statut).toBe("arrive");
  });

  it("ne refait pas vibrer une étape déjà annoncée après un recalcul", () => {
    releve(850, 0, 0);
    const { result, rerender } = renderHook((o: OptionsNavigation) => useNavigation(o), { initialProps: options() });
    expect(result.current.vue.annonce).toBe("Étape Puits à moins de 200 m.");
    expect(vibrate).toHaveBeenCalledTimes(1);
    const recalculee = Array.from({ length: 13 }, (_, i) => decale(850 + i * 100, 0));
    rerender(options({ route: recalculee }));
    expect(result.current.vue.statut).toBe("en-route");
    expect(result.current.vue.distanceRestanteM).toBeCloseTo(1200, -1);
    expect(vibrate).toHaveBeenCalledTimes(1);
  });

  it("reste en attente sur une route trop courte, et relaie l'erreur GPS", () => {
    releve(0, 0, 0);
    gps.etat = { ...gps.etat, erreur: "Position indisponible (pas de signal GPS)." };
    const { result } = renderHook(() => useNavigation(options({ route: [O] })));
    expect(result.current.vue).toMatchObject({ statut: "attente", erreurGps: "Position indisponible (pas de signal GPS)." });
  });

  it("ne vibre pas sur un téléphone sans vibreur", () => {
    Reflect.deleteProperty(navigator, "vibrate");
    releve(1990, 0, 0);
    const { result } = renderHook(() => useNavigation(options()));
    expect(result.current.vue.statut).toBe("arrive");
  });
});
