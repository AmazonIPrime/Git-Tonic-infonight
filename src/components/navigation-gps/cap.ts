"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ecartAngulaire, lisserCap, normaliserCap } from "@/lib/domain/navigation";

export type SourceCap = "boussole" | "gps";
/** indisponible : pas de capteur d'orientation ; a-demander : iPhone, accès à demander par un geste de l'utilisateur. */
export type PermissionBoussole = "indisponible" | "a-demander" | "accordee" | "refusee";

export type EtatCap = {
  /** Cap réel en degrés (0 = nord), null s'il est inconnu. */
  cap: number | null;
  source: SourceCap | null;
  permission: PermissionBoussole;
  /** À appeler DANS le gestionnaire d'un clic (iOS refuse la demande hors d'un geste de l'utilisateur). */
  demander: () => Promise<void>;
};

export type OptionsCap = {
  actif: boolean;
  /** Cap du déplacement mesuré par le GPS, en repli quand la boussole manque. */
  capGps?: number | null;
  vitesseMs?: number | null;
};

/** Au-dessous de cette vitesse, le cap GPS n'a pas de sens (il tourne au hasard quand on est arrêté). */
export const VITESSE_CAP_GPS_MS = 0.5;
/** Nombre de mesures de boussole moyennées. */
const FENETRE = 5;
/** On ne redessine pas pour moins de 2° : la boussole envoie des dizaines de mesures par seconde. */
const PAS_MIN_DEG = 2;

type EvenementOrientation = DeviceOrientationEvent & { webkitCompassHeading?: number; webkitCompassAccuracy?: number };
type ConstructeurOrientation = { requestPermission?: () => Promise<PermissionState | "granted" | "denied"> };

function constructeur(): ConstructeurOrientation | undefined {
  return (window as unknown as { DeviceOrientationEvent?: ConstructeurOrientation }).DeviceOrientationEvent;
}

/** Ce que le navigateur permet, lu après l'hydratation (pas de window côté serveur). */
function permissionInitiale(): PermissionBoussole {
  const c = constructeur();
  if (c === undefined) return "indisponible";
  return typeof c.requestPermission === "function" ? "a-demander" : "accordee";
}

const sansAbonnement = () => () => {};

/** Angle de l'écran (paysage) : la boussole donne le cap du haut du téléphone en portrait. */
function angleEcran(): number {
  return window.screen?.orientation?.angle ?? 0;
}

/**
 * Cap d'un événement d'orientation, ou null s'il n'est pas rapporté au nord : webkitCompassHeading sur iPhone,
 * alpha absolu ailleurs. Un alpha relatif (repère arbitraire) n'est pas un cap : on l'ignore.
 */
export function capEvenement(e: EvenementOrientation): number | null {
  if (typeof e.webkitCompassHeading === "number" && Number.isFinite(e.webkitCompassHeading)) {
    // Précaution : pour CoreLocation, une précision négative signale un cap invalide (boussole non étalonnée).
    if (typeof e.webkitCompassAccuracy === "number" && e.webkitCompassAccuracy < 0) return null;
    return normaliserCap(e.webkitCompassHeading + angleEcran());
  }
  const absolu = e.type === "deviceorientationabsolute" || e.absolute;
  if (!absolu || e.alpha === null || !Number.isFinite(e.alpha)) return null;
  return normaliserCap(360 - e.alpha + angleEcran());
}

/**
 * Cap réel de l'explorateur : boussole du téléphone (DeviceOrientation), sinon cap du déplacement GPS quand il
 * marche, sinon null. Les écouteurs sont retirés à l'arrêt.
 */
export function useCap({ actif, capGps = null, vitesseMs = null }: OptionsCap): EtatCap {
  const initiale = useSyncExternalStore(sansAbonnement, permissionInitiale, () => "indisponible" as const);
  const [reponse, setReponse] = useState<"accordee" | "refusee" | null>(null);
  const [capBoussole, setCapBoussole] = useState<number | null>(null);
  const mesures = useRef<number[]>([]);
  const permission: PermissionBoussole = initiale === "a-demander" && reponse !== null ? reponse : initiale;
  // À l'arrêt, on oublie le dernier cap : à la reprise, il serait faux tant que la boussole n'a rien renvoyé.
  if (!actif && capBoussole !== null) setCapBoussole(null);

  useEffect(() => {
    if (!actif || permission !== "accordee") return;
    mesures.current = [];
    const ecouter = (e: Event) => {
      const cap = capEvenement(e as EvenementOrientation);
      if (cap === null) return;
      const liste = [...mesures.current, cap].slice(-FENETRE);
      mesures.current = liste;
      const lisse = lisserCap(liste);
      if (lisse === null) return;
      setCapBoussole((precedent) => (precedent === null || Math.abs(ecartAngulaire(lisse, precedent)) >= PAS_MIN_DEG ? lisse : precedent));
    };
    // Android (Chrome) : l'événement absolu existe à part ; iPhone : deviceorientation porte webkitCompassHeading.
    const nom = "ondeviceorientationabsolute" in window ? "deviceorientationabsolute" : "deviceorientation";
    window.addEventListener(nom, ecouter);
    return () => window.removeEventListener(nom, ecouter);
  }, [actif, permission]);

  const demander = useCallback(async () => {
    const c = constructeur();
    if (typeof c?.requestPermission !== "function") return;
    try {
      // Appel direct sur le constructeur (Safari attend this = DeviceOrientationEvent), avant tout await.
      setReponse((await c.requestPermission()) === "granted" ? "accordee" : "refusee");
    } catch {
      setReponse("refusee");
    }
  }, []);

  if (actif && capBoussole !== null && permission === "accordee") return { cap: capBoussole, source: "boussole", permission, demander };
  if (actif && capGps !== null && vitesseMs !== null && vitesseMs > VITESSE_CAP_GPS_MS) {
    return { cap: normaliserCap(capGps), source: "gps", permission, demander };
  }
  return { cap: null, source: null, permission, demander };
}
