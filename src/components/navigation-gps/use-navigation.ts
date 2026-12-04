"use client";

import { useEffect, useState } from "react";
import { useSuiviPosition, type EtatPosition } from "@/components/carte/position";
import {
  ANTICIPATION_M,
  capVers,
  choisirInstruction,
  directionRelative,
  ecartAngulaire,
  estimerArrivee,
  pointLeLong,
  type Consigne,
  type EstimationArrivee,
  type EtapeNav,
  type EtatSuivi,
  type Instruction,
  type ManoeuvreNav,
  type ProchaineEtape,
} from "@/lib/domain/navigation";
import type { PointGps } from "@/lib/domain/trajet";
import { useCap, type EtatCap, type SourceCap } from "./cap";
import { avancer, messageAlerte, preparerRoute, VIBRATIONS, type Progression, type RoutePreparee } from "./progression";
import { useVeille } from "./veille";

export type OptionsNavigation = {
  /** Tracé suivi (au moins deux points). */
  route: readonly PointGps[];
  etapes?: readonly EtapeNav[];
  /** Manœuvres OSRM (lireManoeuvresOsrm) ; sans elles, l'instruction est un cap. */
  manoeuvres?: readonly ManoeuvreNav[];
  /** Vitesse de marche prévue (vitesseTheorique du résumé, Tobler), null si inconnue. */
  vitesseTheoriqueMs: number | null;
  /** Nom de l'arrivée, affiché après la dernière étape. */
  nomArrivee?: string | null;
  actif: boolean;
};

export type StatutNavigation = "attente" | "en-route" | "hors-itineraire" | "arrive";

/** Tout ce que les bandeaux affichent, déjà calculé. */
export type VueNavigation = {
  statut: StatutNavigation;
  instruction: Instruction | null;
  /** Nom de la prochaine étape, ou de l'arrivée. */
  nomCible: string | null;
  /** Rotation de la flèche : relative au téléphone si le cap est connu, sinon par rapport au nord. */
  angleFleche: number | null;
  repereFleche: "telephone" | "nord";
  consigne: Consigne | null;
  ecartM: number | null;
  distanceRestanteM: number | null;
  progression: number;
  estimation: EstimationArrivee | null;
  /** Texte de la dernière alerte, pour la zone aria-live. */
  annonce: string;
  /** Numéro de la dernière alerte (0 sans alerte) : change à chaque alerte, même si le texte est le même. */
  numeroAnnonce: number;
  erreurGps: string | null;
  sourceCap: SourceCap | null;
};

export type Navigation = {
  vue: VueNavigation;
  suivi: EtatSuivi | null;
  /** Prochaine étape non atteinte (index dans `etapes`) : un recalcul ne renvoie que les étapes à partir de celle-ci. */
  prochaine: ProchaineEtape | null;
  gps: EtatPosition & { relancer: () => void };
  cap: EtatCap;
  ecranAllume: boolean;
};

const AUCUNE_ETAPE: readonly EtapeNav[] = [];
const AUCUNE_MANOEUVRE: readonly ManoeuvreNav[] = [];

/**
 * Empreinte du contenu de la route, des étapes et des manœuvres : une route recalculée repart de zéro, un tableau
 * recréé à l'identique (prop écrite en ligne) ne relance rien.
 */
function empreinte(route: readonly PointGps[], etapes: readonly EtapeNav[], manoeuvres: readonly ManoeuvreNav[]): string {
  let lat = 0;
  let lon = 0;
  for (let i = 0; i < route.length; i++) {
    lat += route[i].lat * (i + 1);
    lon += route[i].lon * (i + 1);
  }
  return `${route.length}|${lat}|${lon}|${JSON.stringify(etapes)}|${JSON.stringify(manoeuvres)}`;
}

type EtatInterne = { empreinte: string; route: RoutePreparee | null; progression: Progression | null };

function vueDe(p: Progression | null, route: RoutePreparee | null, capActuel: number | null, o: { vitesseTheoriqueMs: number | null; nomArrivee: string | null; mesureeLe: Date | null; position: PointGps | null }) {
  if (p === null || route === null || o.position === null || o.mesureeLe === null) return null;
  const { suivi, prochaine } = p;
  const capCible = capVers(o.position, pointLeLong(route.route, route.cumuls, suivi.distanceParcourueM + ANTICIPATION_M));
  const instruction = choisirInstruction(suivi, route.manoeuvres, { cap: capCible, distanceM: prochaine ? prochaine.distanceM : suivi.distanceRestanteM });
  let statut: StatutNavigation = "en-route";
  if (p.arrive) statut = "arrive";
  else if (p.hors) statut = "hors-itineraire";
  return {
    statut,
    instruction,
    nomCible: prochaine ? prochaine.etape.nom : o.nomArrivee,
    angleFleche: capActuel === null ? capCible : ecartAngulaire(capCible, capActuel),
    repereFleche: capActuel === null ? ("nord" as const) : ("telephone" as const),
    consigne: capActuel === null ? null : directionRelative(capCible, capActuel),
    ecartM: suivi.ecartM,
    distanceRestanteM: suivi.distanceRestanteM,
    progression: suivi.progression,
    estimation: estimerArrivee(suivi.distanceRestanteM, p.mouvement.vitesseMs, o.vitesseTheoriqueMs, o.mesureeLe),
  };
}

/**
 * Navigation en temps réel le long d'une route : GPS suivi en continu, boussole, écran gardé allumé, position sur
 * la route, instruction, heure d'arrivée. Vibre et annonce une seule fois chaque événement (sortie de l'itinéraire,
 * approche d'une étape, arrivée). Rien n'est inventé : sans relevé GPS réel, la vue reste « en attente ».
 */
export function useNavigation({
  route,
  etapes = AUCUNE_ETAPE,
  manoeuvres = AUCUNE_MANOEUVRE,
  vitesseTheoriqueMs,
  nomArrivee = null,
  actif,
}: OptionsNavigation): Navigation {
  const gps = useSuiviPosition(actif);
  const ecranAllume = useVeille(actif).active;
  const signature = empreinte(route, etapes, manoeuvres);
  const [etat, setEtat] = useState<EtatInterne>({ empreinte: "", route: null, progression: null });
  const mesure = gps.mesureeLe?.getTime() ?? null;
  // useSuiviPosition garde son dernier relevé quand le suivi est coupé : à la reprise, ce relevé est périmé (position
  // et heure d'hier). On note son heure au redémarrage et on attend un relevé plus récent.
  const [session, setSession] = useState<{ actif: boolean; perimeAvantMs: number | null }>(() => ({ actif, perimeAvantMs: null }));
  let perimeAvantMs = session.perimeAvantMs;
  if (session.actif !== actif) {
    perimeAvantMs = actif ? mesure : null;
    setSession({ actif, perimeAvantMs });
  }
  const perime = mesure !== null && perimeAvantMs !== null && mesure <= perimeAvantMs;

  // État ajusté pendant le rendu (et non dans un effet) : un nouveau relevé ou une nouvelle route recalcule tout de suite.
  const routeValide = route.length >= 2;
  const nouvelleRoute = etat.empreinte !== signature;
  if (!actif || !routeValide) {
    if (etat.route !== null || etat.empreinte !== "") setEtat({ empreinte: "", route: null, progression: null });
  } else if (gps.position && gps.mesureeLe && mesure !== null && !perime && (nouvelleRoute || etat.progression?.mesureMs !== mesure)) {
    const preparee = nouvelleRoute || etat.route === null ? preparerRoute(route, etapes, manoeuvres) : etat.route;
    const releve = { position: gps.position, precisionM: gps.precisionM, mesureeLe: gps.mesureeLe };
    // Route recalculée : on repart de zéro, en gardant les étapes déjà annoncées (pas de seconde vibration).
    const progression = nouvelleRoute ? avancer(null, releve, preparee, etat.progression) : avancer(etat.progression, releve, preparee);
    setEtat({ empreinte: signature, route: preparee, progression });
  }

  const p = etat.progression;
  const cap = useCap({ actif, capGps: p?.mouvement.capGps ?? null, vitesseMs: p?.mouvement.vitesseMs ?? null });

  const alerte = p?.alerte ?? null;
  useEffect(() => {
    if (alerte === null || typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
    navigator.vibrate(VIBRATIONS[alerte.genre]);
  }, [alerte]);

  const calcule = vueDe(p, etat.route, cap.cap, { vitesseTheoriqueMs, nomArrivee, mesureeLe: gps.mesureeLe, position: gps.position });
  const vue: VueNavigation = {
    ...(calcule ?? {
      statut: "attente" as const,
      instruction: null,
      nomCible: null,
      angleFleche: null,
      repereFleche: "nord" as const,
      consigne: null,
      ecartM: null,
      distanceRestanteM: null,
      progression: 0,
      estimation: null,
    }),
    annonce: messageAlerte(alerte, nomArrivee),
    numeroAnnonce: alerte?.numero ?? 0,
    erreurGps: gps.erreur,
    sourceCap: cap.source,
  };
  return { vue, suivi: p?.suivi ?? null, prochaine: p?.prochaine ?? null, gps, cap, ecranAllume };
}
