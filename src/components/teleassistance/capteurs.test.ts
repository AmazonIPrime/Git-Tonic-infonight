import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  demanderPermissionMouvement,
  lireBatterie,
  lirePosition,
  magasinCapteurs,
  permissionMouvementRequise,
  positionPourAlerte,
} from "./capteurs";
import { nouvelId } from "./identifiant";
import { creerMagasinLocal, creerMagasinMemoire } from "./magasin";

const T0 = Date.parse("2026-12-04T02:00:00.000Z");
const COORDS = { latitude: 23.5, longitude: 15.25, accuracy: 12.4 };

type Geo = { getCurrentPosition: ReturnType<typeof vi.fn> };

function geoQuiRepond(timestamp = T0): Geo {
  return { getCurrentPosition: vi.fn((ok: PositionCallback) => ok({ coords: COORDS, timestamp } as unknown as GeolocationPosition)) };
}

function geoQuiEchoue(code: number): Geo {
  return { getCurrentPosition: vi.fn((_: PositionCallback, ko: PositionErrorCallback) => ko({ code } as GeolocationPositionError)) };
}

describe("capteurs réels du téléphone", () => {
  beforeEach(() => magasinCapteurs.ecrire(magasinCapteurs.initial));
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("relève la position GPS avec son heure de mesure et sa précision", async () => {
    const geo = geoQuiRepond();
    vi.stubGlobal("navigator", { geolocation: geo });
    expect(await lirePosition()).toEqual({ lat: 23.5, lon: 15.25, precisionM: 12, mesureeLe: "2026-12-04T02:00:00.000Z" });
    expect(geo.getCurrentPosition.mock.calls[0][2]).toEqual({ enableHighAccuracy: true, maximumAge: 60_000, timeout: 20_000 });
    expect(magasinCapteurs.lire().gps).toBe("actif");
  });

  it("dit un GPS refusé, introuvable ou absent, sans inventer de position", async () => {
    vi.stubGlobal("navigator", { geolocation: geoQuiEchoue(1) });
    expect(await lirePosition()).toBeNull();
    expect(magasinCapteurs.lire().gps).toBe("refuse");
    vi.stubGlobal("navigator", { geolocation: geoQuiEchoue(3) });
    await lirePosition();
    expect(magasinCapteurs.lire().gps).toBe("recherche");
    vi.stubGlobal("navigator", {});
    await lirePosition();
    expect(magasinCapteurs.lire()).toMatchObject({ gps: "indisponible", position: null });
  });

  it("ne reste pas bloqué sur une demande d'autorisation sans réponse : null après le délai et une marge", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("navigator", { geolocation: { getCurrentPosition: vi.fn() } });
    let fini = false;
    const attente = lirePosition().then((p) => {
      fini = true;
      return p;
    });
    await vi.advanceTimersByTimeAsync(24_999);
    expect(fini).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await attente).toBeNull();
    const sansDelai = lirePosition({});
    await vi.advanceTimersByTimeAsync(25_000);
    expect(await sansDelai).toBeNull();
    const court = positionPourAlerte(T0 + 10 * 60_000);
    await vi.advanceTimersByTimeAsync(13_000);
    expect(await court).toBeNull();
  });

  it("joint à une alerte la dernière position fraîche, sinon en redemande une, sinon garde l'ancienne", async () => {
    const geo = geoQuiRepond(T0);
    vi.stubGlobal("navigator", { geolocation: geo });
    await lirePosition();
    expect(await positionPourAlerte(T0 + 60_000)).toMatchObject({ lat: 23.5 });
    expect(geo.getCurrentPosition).toHaveBeenCalledOnce();
    await positionPourAlerte(T0 + 10 * 60_000);
    expect(geo.getCurrentPosition).toHaveBeenCalledTimes(2);
    expect(geo.getCurrentPosition.mock.calls[1][2]).toMatchObject({ timeout: 8000 });
    vi.stubGlobal("navigator", { geolocation: geoQuiEchoue(2) });
    expect(await positionPourAlerte(T0 + 10 * 60_000)).toMatchObject({ mesureeLe: "2026-12-04T02:00:00.000Z" });
  });

  it("lit la batterie là où le navigateur la donne, « indisponible » ailleurs", async () => {
    vi.stubGlobal("navigator", { getBattery: () => Promise.resolve({ level: 0.634, charging: true }) });
    expect(await lireBatterie()).toEqual({ niveau: 0.63, enCharge: true });
    expect(await lireBatterie()).toEqual({ niveau: 0.63, enCharge: true });
    expect(magasinCapteurs.lire().batterie).toEqual({ niveau: 0.63, enCharge: true });
    vi.stubGlobal("navigator", { getBattery: () => Promise.reject(new Error("interdit")) });
    expect(await lireBatterie()).toBeNull();
    expect(magasinCapteurs.lire().batterie).toBe("indisponible");
    vi.stubGlobal("navigator", {});
    expect(await lireBatterie()).toBeNull();
  });

  it("demande l'accès au capteur de mouvement sur iOS, dans le geste, et retient la réponse", async () => {
    const requestPermission = vi.fn(() => Promise.resolve("granted"));
    vi.stubGlobal("DeviceMotionEvent", { requestPermission });
    expect(permissionMouvementRequise()).toBe(true);
    const promesse = demanderPermissionMouvement();
    // Appel synchrone : iOS refuse la demande dès que le geste est passé (après un await).
    expect(requestPermission).toHaveBeenCalledOnce();
    expect(await promesse).toBe("actif");
    requestPermission.mockResolvedValueOnce("denied");
    expect(await demanderPermissionMouvement()).toBe("refuse");
    requestPermission.mockRejectedValueOnce(new Error("pas de geste"));
    expect(await demanderPermissionMouvement()).toBe("refuse");
    expect(magasinCapteurs.lire().mouvement).toBe("refuse");
  });

  it("n'a rien à demander hors iOS, et dit un capteur absent", async () => {
    vi.stubGlobal("DeviceMotionEvent", class {});
    expect(permissionMouvementRequise()).toBe(false);
    expect(await demanderPermissionMouvement()).toBe("inconnu");
    vi.stubGlobal("DeviceMotionEvent", undefined);
    expect(permissionMouvementRequise()).toBe(false);
    expect(await demanderPermissionMouvement()).toBe("indisponible");
    expect(magasinCapteurs.lire()).toMatchObject({ mouvement: "indisponible", chute: "indisponible" });
  });
});

describe("outils du téléphone", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it("fabrique des identifiants acceptés par le serveur, même sans crypto.randomUUID (HTTP)", () => {
    expect(nouvelId()).toMatch(/^[A-Za-z0-9-]{8,64}$/);
    Object.defineProperty(crypto, "randomUUID", { value: undefined, configurable: true });
    try {
      const id = nouvelId();
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
      expect(nouvelId()).not.toBe(id);
    } finally {
      Reflect.deleteProperty(crypto, "randomUUID");
    }
    expect(nouvelId()).toMatch(/^[A-Za-z0-9-]{8,64}$/);
  });

  it("garde un magasin en mémoire quand le stockage est refusé, et prévient ses abonnés", () => {
    const magasin = creerMagasinLocal<number[]>("qg-essai", (b) => (Array.isArray(b) ? b : []), []);
    const rappel = vi.fn();
    const desabonner = magasin.sAbonner(rappel);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("plein");
    });
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("interdit");
    });
    magasin.ecrire([1, 2]);
    expect(magasin.lire()).toEqual([1, 2]);
    expect(rappel).toHaveBeenCalledOnce();
    desabonner();
    const memoire = creerMagasinMemoire("a");
    const r2 = vi.fn();
    memoire.sAbonner(r2);
    memoire.ecrire("b");
    expect(memoire.lire()).toBe("b");
    expect(r2).toHaveBeenCalledOnce();
  });
});
