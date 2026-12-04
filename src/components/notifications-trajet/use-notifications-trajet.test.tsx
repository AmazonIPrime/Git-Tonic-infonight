import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Navigation } from "@/components/navigation-gps/use-navigation";
import type { ChaleurPosition } from "./declencheurs";
import { DUREE_NOTIFICATION_MS } from "./file";
import { useNotificationsTrajet, VIBRATIONS_NOTIFICATION } from "./use-notifications-trajet";

const meteo = vi.hoisted(() => ({ chaleur: null as ChaleurPosition | null }));
vi.mock("./chaleur", () => ({ useChaleurPosition: () => meteo.chaleur }));

type Etat = { vue?: Record<string, unknown>; precisionM?: number | null; actif?: boolean; recalcul?: { enCours: boolean; erreur: string | null } };
const REPOS = { enCours: false, erreur: null };

function props({ vue = {}, precisionM = 8, actif = true, recalcul = REPOS }: Etat = {}) {
  const nav = {
    vue: { statut: "en-route", instruction: null, distanceRestanteM: 3000, erreurGps: null, ...vue },
    prochaine: null,
    gps: { position: { lat: -24.7, lon: 15.3 }, precisionM },
  } as unknown as Navigation;
  return { nav, recalcul, restantes: [], actif };
}

const virage = (distanceM: number) => ({ genre: "manoeuvre", texte: "Tourner à droite sur Piste D1", distanceM, manoeuvre: { point: { lat: -24.71, lon: 15.31 }, type: "turn", modificateur: "right", nom: "" } });

const avancer = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
const vibrate = vi.fn();
beforeEach(() => {
  vi.useFakeTimers();
  meteo.chaleur = null;
  vibrate.mockClear();
  Object.defineProperty(navigator, "vibrate", { value: vibrate, configurable: true });
});
afterEach(() => {
  vi.useRealTimers();
  Reflect.deleteProperty(navigator, "vibrate");
});

describe("useNotificationsTrajet", () => {
  it("annonce la manœuvre à 200 m puis à 50 m (la plus pressante passe devant), une fois chacune", () => {
    const { result, rerender } = renderHook((p) => useNotificationsTrajet(p), { initialProps: props({ vue: { instruction: virage(260) } }) });
    expect(result.current.courante).toBeNull();
    rerender(props({ vue: { instruction: virage(190) } }));
    expect(result.current.courante).toMatchObject({ titre: "Tourner à droite sur Piste D1", detail: "Dans 200 m", niveau: "info" });
    // Relevés suivants à la même distance : pas de doublon.
    rerender(props({ vue: { instruction: virage(180) } }));
    expect(result.current.enAttente).toBe(0);
    rerender(props({ vue: { instruction: virage(45) } }));
    expect(result.current.courante).toMatchObject({ detail: "Dans 50 m", niveau: "important" });
    // « Dans 200 m » repart en attente, sans doublon, puis passe quand le 50 m disparaît seul.
    expect(result.current.enAttente).toBe(1);
    avancer(DUREE_NOTIFICATION_MS);
    expect(result.current.courante).toMatchObject({ detail: "Dans 200 m" });
    avancer(DUREE_NOTIFICATION_MS);
    expect(result.current.courante).toBeNull();
    rerender(props({ vue: { instruction: virage(40) } }));
    expect(result.current.courante).toBeNull();
  });

  it("vibre brièvement pour une notification importante ou urgente, pas pour une simple info", () => {
    const { rerender } = renderHook((p) => useNotificationsTrajet(p), { initialProps: props() });
    rerender(props({ vue: { instruction: virage(150) } }));
    expect(vibrate).not.toHaveBeenCalled();
    rerender(props({ vue: { instruction: virage(150) }, precisionM: 160 }));
    expect(vibrate).toHaveBeenCalledWith(VIBRATIONS_NOTIFICATION.important);
    avancer(DUREE_NOTIFICATION_MS);
    rerender(props({ vue: { erreurGps: "Signal GPS perdu." } }));
    expect(vibrate).toHaveBeenLastCalledWith(VIBRATIONS_NOTIFICATION.urgence);
  });

  it("ne revibre pas pour la sortie de l'itinéraire, que la navigation a déjà signalée", () => {
    const { result, rerender } = renderHook((p) => useNotificationsTrajet(p), { initialProps: props() });
    rerender(props({ vue: { statut: "hors-itineraire" } }));
    expect(result.current.courante).toMatchObject({ titre: "Hors itinéraire", dejaSignalee: true });
    expect(vibrate).not.toHaveBeenCalled();
  });

  it("suit le recalcul puis l'échec, et se ferme au balayage", () => {
    const { result, rerender } = renderHook((p) => useNotificationsTrajet(p), { initialProps: props({ vue: { statut: "hors-itineraire" } }) });
    rerender(props({ vue: { statut: "hors-itineraire" }, recalcul: { enCours: true, erreur: null } }));
    rerender(props({ vue: { statut: "hors-itineraire" }, recalcul: { enCours: false, erreur: "Pas de réseau : itinéraire impossible à calculer." } }));
    expect(result.current.courante).toMatchObject({ cle: "recalcul", niveau: "important", detail: "Pas de réseau : itinéraire impossible à calculer." });
    act(() => result.current.fermer(result.current.courante?.id ?? -1));
    expect(result.current.courante).toBeNull();
  });

  it("signale la chaleur de la maille sous la position", () => {
    const { result, rerender } = renderHook((p) => useNotificationsTrajet(p), { initialProps: props() });
    meteo.chaleur = { niveau: 4, libelle: "danger extrême", temperatureC: 49 };
    rerender(props());
    expect(result.current.courante).toMatchObject({ titre: "Chaleur critique", niveau: "urgence" });
    expect(vibrate).toHaveBeenCalledWith(VIBRATIONS_NOTIFICATION.urgence);
  });

  it("ne lève rien tant que la navigation n'est pas active, et repart de zéro à la reprise", () => {
    const { result, rerender } = renderHook((p) => useNotificationsTrajet(p), { initialProps: props({ actif: false, vue: { instruction: virage(150) } }) });
    expect(result.current.courante).toBeNull();
    rerender(props({ actif: true, vue: { instruction: virage(150) } }));
    expect(result.current.courante).toMatchObject({ detail: "Dans 200 m" });
  });

  it("n'échoue pas sur un navigateur sans vibration", () => {
    Reflect.deleteProperty(navigator, "vibrate");
    const { result, rerender } = renderHook((p) => useNotificationsTrajet(p), { initialProps: props() });
    rerender(props({ vue: { erreurGps: "Signal GPS perdu." } }));
    expect(result.current.courante?.titre).toBe("Signal GPS perdu");
  });
});
