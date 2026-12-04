/**
 * Étapes et itinéraire de l'écran carte : ce que l'explorateur choisit (départ, arrivée) et ce que le serveur
 * calcule. Fonctions pures, sans réseau.
 */
import type { Itineraire, ModeItineraire, ResultatRecherche } from "@/lib/domain/itineraire";
import { nomParDefaut } from "@/components/accueil/titre-trajet";
import { estPointGps, type PointGps } from "@/lib/domain/trajet";
import { formaterDistance, formaterDuree } from "../trajet/format";

/**
 * Une étape : la position GPS (lue au moment du calcul), une adresse trouvée, un lieu enregistré, un point touché.
 * `detail` : précision Photon d'une adresse (« 75001 Paris, … »), d'où la ville du nom proposé à l'enregistrement.
 */
export type Etape = { nom: string; point: PointGps | null; genre: "position" | "adresse" | "lieu" | "carte"; detail?: string };

export const MA_POSITION: Etape = { nom: "Ma position", point: null, genre: "position" };

export type ResumeItineraire = {
  distanceM: number;
  deniveleMonteeM: number;
  deniveleDescenteM: number;
  dureeH: number;
  altitudesIncompletes: boolean;
};

/** Ce que la feuille montre : un itinéraire calculé (enregistrable) ou un trajet enregistré. */
export type Affichage = {
  titre: string;
  mode: ModeItineraire | "enregistre";
  source: string;
  points: PointGps[];
  resume: ResumeItineraire;
  /** Nom proposé à l'enregistrement ; null pour un trajet déjà enregistré. */
  nomPropose: string | null;
};

/** Mode écrit en clair, pour quelqu'un qui marche. */
export const MODES: Record<Affichage["mode"], string> = {
  pied: "À pied par sentier",
  "vol-oiseau": "À vol d'oiseau, hors piste",
  mixte: "En partie à pied, en partie hors piste",
  enregistre: "Trajet enregistré",
};

/** Point d'une étape ; « Ma position » prend la dernière position GPS réelle, null si elle est inconnue. */
export function pointDe(etape: Etape, position: PointGps | null): PointGps | null {
  return etape.genre === "position" ? position : etape.point;
}

const enParam = (p: PointGps) => `${p.lat},${p.lon}`;

export function urlItineraire(de: PointGps, a: PointGps): string {
  return `/api/geo/itineraire?${new URLSearchParams({ de: enParam(de), a: enParam(a) }).toString()}`;
}

export function urlRecherche(q: string, pres: PointGps | null): string {
  const params = new URLSearchParams({ q });
  if (pres) {
    params.set("lat", pres.lat.toFixed(2));
    params.set("lon", pres.lon.toFixed(2));
  }
  return `/api/geo/recherche?${params.toString()}`;
}

function objet(v: unknown): Record<string, unknown> | null {
  return typeof v === "object" && v !== null ? (v as Record<string, unknown>) : null;
}

const nombre = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Réponse de /api/geo/itineraire, vérifiée ; null si elle ne ressemble pas à ce qu'on attend. */
export function lireReponseItineraire(json: unknown): { itineraire: Itineraire; resume: ResumeItineraire } | null {
  const racine = objet(json);
  const it = objet(racine?.itineraire);
  const r = objet(racine?.resume);
  if (!it || !r) return null;
  const modeOk = it.mode === "pied" || it.mode === "vol-oiseau" || it.mode === "mixte";
  const points = Array.isArray(it.points) && it.points.length > 1 && it.points.every(estPointGps) ? (it.points as PointGps[]) : null;
  const chiffres = [r.distanceM, r.deniveleMonteeM, r.deniveleDescenteM, r.dureeH].every(nombre);
  if (!modeOk || !points || typeof it.source !== "string" || !chiffres) return null;
  return {
    itineraire: { mode: it.mode as ModeItineraire, points, source: it.source },
    resume: {
      distanceM: r.distanceM as number,
      deniveleMonteeM: r.deniveleMonteeM as number,
      deniveleDescenteM: r.deniveleDescenteM as number,
      dureeH: r.dureeH as number,
      altitudesIncompletes: r.altitudesIncompletes === true,
    },
  };
}

/** Nom proposé pour enregistrer l'itinéraire : « Départ → Arrivée » en noms courts (voir nomParDefaut). */
export function nomPropose(depart: Etape, arrivee: Etape, maintenant: Date): string {
  return nomParDefaut(depart, arrivee, maintenant);
}

/** Ligne de la feuille fermée : « 12,4 km · 3 h 10 de marche · à pied par sentier ». */
export function resumeCourt(a: Affichage): string {
  return `${formaterDistance(a.resume.distanceM)} · ${formaterDuree(a.resume.dureeH)} de marche · ${MODES[a.mode].toLowerCase()}`;
}

/** Résultats de /api/geo/recherche, sans les entrées mal formées. */
export function lireResultatsRecherche(json: unknown): ResultatRecherche[] {
  const liste = objet(json)?.resultats;
  if (!Array.isArray(liste)) return [];
  return liste.filter((r): r is ResultatRecherche => {
    const o = objet(r);
    return o !== null && typeof o.nom === "string" && typeof o.detail === "string" && estPointGps({ lat: o.lat, lon: o.lon });
  });
}
