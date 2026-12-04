import type { BatterieEntrante, PositionEntrante } from "@/lib/domain/qg-contrat";
import type { EtatVerrou } from "@/app/qg/verrou-ecran";
import { creerMagasinMemoire, useMagasin } from "./magasin";

/**
 * Capteurs RÉELS du téléphone (Geolocation, Battery Status, DeviceMotion, Wake Lock) : leur état, pour la page
 * « Ce téléphone », et la dernière position et la dernière batterie lues. Rien n'est jamais supposé : un capteur
 * absent vaut « indisponible ».
 */
export type EtatGps = "inconnu" | "actif" | "recherche" | "refuse" | "indisponible";
export type EtatMouvement = "inconnu" | "actif" | "a_autoriser" | "refuse" | "indisponible";
export type EtatChute = "inconnu" | "actif" | "indisponible";

export type Capteurs = {
  gps: EtatGps;
  position: PositionEntrante | null;
  mouvement: EtatMouvement;
  chute: EtatChute;
  /** null : pas encore lue ; « indisponible » : navigateur sans Battery Status API (iOS, Firefox). */
  batterie: BatterieEntrante | "indisponible" | null;
  /** Écran gardé allumé (Wake Lock) pendant la télé-assistance. */
  ecran: EtatVerrou;
};

const INITIAL: Capteurs = { gps: "inconnu", position: null, mouvement: "inconnu", chute: "inconnu", batterie: null, ecran: "attente" };
export const magasinCapteurs = creerMagasinMemoire<Capteurs>(INITIAL);

export function majCapteurs(partiel: Partial<Capteurs>) {
  const actuel = magasinCapteurs.lire();
  const change = (Object.keys(partiel) as (keyof Capteurs)[]).some((cle) => partiel[cle] !== actuel[cle]);
  if (change) magasinCapteurs.ecrire({ ...actuel, ...partiel });
}

export function useCapteurs(): Capteurs {
  return useMagasin(magasinCapteurs);
}

/** Options du relevé GPS : une position fraîche, au plus une minute d'âge, abandon après 20 s (pas de suivi continu). */
export const OPTIONS_GPS: PositionOptions = { enableHighAccuracy: true, maximumAge: 60_000, timeout: 20_000 };
/** Une position plus vieille que ça n'accompagne plus un SOS ou une chute sans en redemander une. */
const POSITION_FRAICHE_MS = 2 * 60_000;
/** Délai maximal pour joindre une position à une alerte : l'alerte part ensuite, avec la dernière connue. */
const ATTENTE_POSITION_ALERTE_MS = 8000;
/** Délai d'un relevé sans `timeout` demandé. */
const ATTENTE_POSITION_MAX_MS = 20_000;

/**
 * Marge au-delà du délai demandé : selon la spécification Geolocation, le délai ne court qu'une fois l'autorisation
 * obtenue. Une demande d'autorisation restée sans réponse ne doit pas bloquer un battement ni un SOS.
 */
const MARGE_AUTORISATION_MS = 5000;

/** Relève la position (Geolocation API) ; null si refusée, introuvable, absente ou sans réponse à temps. Met à jour l'état du GPS. */
export function lirePosition(options: PositionOptions = OPTIONS_GPS): Promise<PositionEntrante | null> {
  const geo = typeof navigator === "undefined" ? undefined : navigator.geolocation;
  if (!geo) {
    majCapteurs({ gps: "indisponible" });
    return Promise.resolve(null);
  }
  return new Promise((resoudre) => {
    const abandon = setTimeout(() => resoudre(null), (options.timeout ?? ATTENTE_POSITION_MAX_MS) + MARGE_AUTORISATION_MS);
    geo.getCurrentPosition(
      ({ coords, timestamp }) => {
        const position: PositionEntrante = {
          lat: coords.latitude,
          lon: coords.longitude,
          precisionM: Number.isFinite(coords.accuracy) ? Math.round(coords.accuracy) : null,
          mesureeLe: new Date(timestamp).toISOString(),
        };
        clearTimeout(abandon);
        majCapteurs({ gps: "actif", position });
        resoudre(position);
      },
      (erreur) => {
        clearTimeout(abandon);
        majCapteurs({ gps: erreur.code === 1 ? "refuse" : "recherche" });
        resoudre(null);
      },
      options,
    );
  });
}

/** Position à joindre à une alerte : la dernière si elle est fraîche, sinon un relevé borné à quelques secondes. */
export async function positionPourAlerte(maintenantMs = Date.now()): Promise<PositionEntrante | null> {
  const connue = magasinCapteurs.lire().position;
  if (connue && maintenantMs - Date.parse(connue.mesureeLe) <= POSITION_FRAICHE_MS) return connue;
  const fraiche = await lirePosition({ ...OPTIONS_GPS, timeout: ATTENTE_POSITION_ALERTE_MS });
  return fraiche ?? connue;
}

type Batterie = { level: number; charging: boolean };
type NavigatorBatterie = Navigator & { getBattery?: () => Promise<Batterie> };

/** Batterie (Battery Status API, Chromium seulement) ; null ailleurs, jamais une valeur supposée. */
export async function lireBatterie(): Promise<BatterieEntrante | null> {
  const nav = (typeof navigator === "undefined" ? undefined : navigator) as NavigatorBatterie | undefined;
  if (typeof nav?.getBattery !== "function") {
    majCapteurs({ batterie: "indisponible" });
    return null;
  }
  try {
    const b = await nav.getBattery();
    const batterie: BatterieEntrante = { niveau: Math.round(b.level * 100) / 100, enCharge: b.charging };
    const precedente = magasinCapteurs.lire().batterie;
    const memeValeur = typeof precedente === "object" && precedente?.niveau === batterie.niveau && precedente.enCharge === batterie.enCharge;
    if (!memeValeur) majCapteurs({ batterie });
    return batterie;
  } catch {
    majCapteurs({ batterie: "indisponible" });
    return null;
  }
}

/** Safari (iOS 13+) demande l'accord de l'utilisateur, pendant un geste, avant de donner le capteur de mouvement. */
type DeviceMotionAvecPermission = { requestPermission?: () => Promise<string> };

export function permissionMouvementRequise(): boolean {
  return typeof DeviceMotionEvent !== "undefined" && typeof (DeviceMotionEvent as unknown as DeviceMotionAvecPermission).requestPermission === "function";
}

/**
 * Demande l'accès au capteur de mouvement. À APPELER EN PREMIER dans le gestionnaire du geste, avant tout await :
 * iOS refuse la demande dès que l'activation par l'utilisateur est perdue.
 */
export function demanderPermissionMouvement(): Promise<EtatMouvement> {
  if (typeof DeviceMotionEvent === "undefined") {
    majCapteurs({ mouvement: "indisponible", chute: "indisponible" });
    return Promise.resolve("indisponible");
  }
  const capteur = DeviceMotionEvent as unknown as DeviceMotionAvecPermission;
  if (!capteur.requestPermission) return Promise.resolve(magasinCapteurs.lire().mouvement);
  return capteur.requestPermission().then(
    (reponse) => {
      const etat: EtatMouvement = reponse === "granted" ? "actif" : "refuse";
      majCapteurs({ mouvement: etat });
      return etat;
    },
    () => {
      majCapteurs({ mouvement: "refuse" });
      return "refuse" as const;
    },
  );
}
