/**
 * Étapes et itinéraire de l'écran carte : ce que l'explorateur choisit (départ, arrivée) et ce que le serveur
 * calcule. Fonctions pures, sans réseau.
 */
import type { Itineraire, ModeItineraire, ResultatRecherche } from "@/lib/domain/itineraire";
import { nomParDefaut } from "@/components/accueil/titre-trajet";
import { ajouterEtape, MAX_LONGUEUR_NOM_ETAPE, serialiserEtapes, type Etape as EtapePassage, type NouvelleEtape, type ResultatEtapes } from "@/lib/domain/etapes";
import type { ManoeuvreNav } from "@/lib/domain/navigation";
import { estPointGps, type PointGps } from "@/lib/domain/trajet";
import { formaterDistance, formaterDuree } from "../trajet/format";

/**
 * Une étape : la position GPS (lue au moment du calcul), une adresse trouvée, un lieu enregistré, un point touché.
 * `detail` : précision Photon d'une adresse (« 75001 Paris, … »), d'où la ville du nom proposé à l'enregistrement.
 */
export type Etape = { nom: string; point: PointGps | null; genre: "position" | "adresse" | "lieu" | "carte"; detail?: string };

export const MA_POSITION: Etape = { nom: "Ma position", point: null, genre: "position" };

export type { EtapePassage };

export type ResumeItineraire = {
  distanceM: number;
  deniveleMonteeM: number;
  deniveleDescenteM: number;
  dureeH: number;
  altitudesIncompletes: boolean;
};

/** Résumé d'un tronçon (départ → étape 1, étape 1 → étape 2…, dernière étape → arrivée), dans l'ordre. */
export type TronconResume = ResumeItineraire & { mode: ModeItineraire };

/** Ce que la feuille montre : un itinéraire calculé (enregistrable) ou un trajet enregistré. */
export type Affichage = {
  titre: string;
  mode: ModeItineraire | "enregistre";
  source: string;
  points: PointGps[];
  resume: ResumeItineraire;
  /** Nom proposé à l'enregistrement ; null pour un trajet déjà enregistré. */
  nomPropose: string | null;
  /** Étapes par lesquelles passe ce tracé, dans l'ordre de la route. */
  etapes: EtapePassage[];
  /** Détail par tronçon (vide si le serveur ne l'a pas donné ou pour un trajet enregistré). */
  troncons: TronconResume[];
  /** Manœuvres OSRM pour la navigation (vide hors sentier et pour un trajet enregistré). */
  manoeuvres: ManoeuvreNav[];
  /** Nom montré à l'arrivée de la navigation. */
  nomArrivee: string;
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

/** Étape de passage tirée d'un choix (adresse, lieu, point touché) : nom borné à ce qu'accepte une étape. */
export function versEtapePassage(e: Etape, point: PointGps): NouvelleEtape {
  return { lat: point.lat, lon: point.lon, nom: e.nom.trim().slice(0, MAX_LONGUEUR_NOM_ETAPE) };
}

/**
 * Ajoute le choix (adresse, lieu, point touché) aux étapes, à la place du plus petit détour entre le départ et
 * l'arrivée connus ; le refus dit pourquoi (maximum, doublon, trop près d'une extrémité…).
 */
export function ajouterChoix(liste: readonly EtapePassage[], choix: Etape, position: PointGps | null, depart: PointGps | null, arrivee: PointGps | null): ResultatEtapes {
  const point = pointDe(choix, position);
  if (!point) return { ok: false, raison: "point", message: "Position GPS inconnue : choisis un autre point." };
  return ajouterEtape(liste, versEtapePassage(choix, point), depart, arrivee);
}

const enParam = (p: PointGps) => `${p.lat},${p.lon}`;

/** Itinéraire du serveur ; les étapes ne sont passées que s'il y en a (format de serialiserEtapes). */
export function urlItineraire(de: PointGps, a: PointGps, etapes: readonly EtapePassage[] = []): string {
  const params = new URLSearchParams({ de: enParam(de), a: enParam(a) });
  if (etapes.length > 0) params.set("etapes", serialiserEtapes(etapes));
  return `/api/geo/itineraire?${params.toString()}`;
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
const estMode = (v: unknown): v is ModeItineraire => v === "pied" || v === "vol-oiseau" || v === "mixte";

/** Résumé chiffré vérifié ; null si un chiffre manque. */
function lireResume(v: unknown): ResumeItineraire | null {
  const r = objet(v);
  if (!r || ![r.distanceM, r.deniveleMonteeM, r.deniveleDescenteM, r.dureeH].every(nombre)) return null;
  return {
    distanceM: r.distanceM as number,
    deniveleMonteeM: r.deniveleMonteeM as number,
    deniveleDescenteM: r.deniveleDescenteM as number,
    dureeH: r.dureeH as number,
    altitudesIncompletes: r.altitudesIncompletes === true,
  };
}

/** Tronçons lus un à un : un tronçon mal formé fait tomber tout le détail (jamais un détail à trous), pas l'itinéraire. */
function lireTroncons(v: unknown): TronconResume[] {
  if (!Array.isArray(v)) return [];
  const lus = v.map((t) => {
    const resume = lireResume(t);
    const mode = objet(t)?.mode;
    return resume && estMode(mode) ? { ...resume, mode } : null;
  });
  return lus.every((t): t is TronconResume => t !== null) ? lus : [];
}

/** Manœuvres valides seulement ; sans elles, la navigation donne un cap. */
function lireManoeuvres(v: unknown): ManoeuvreNav[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((m): ManoeuvreNav[] => {
    const o = objet(m);
    const ok = o && estPointGps(o.point) && typeof o.type === "string" && typeof o.nom === "string";
    if (!ok) return [];
    const modificateur = typeof o.modificateur === "string" ? o.modificateur : null;
    return [{ point: { lat: (o.point as PointGps).lat, lon: (o.point as PointGps).lon }, type: o.type as string, modificateur, nom: o.nom as string }];
  });
}

export type ReponseItineraire = { itineraire: Itineraire; resume: ResumeItineraire; troncons: TronconResume[]; manoeuvres: ManoeuvreNav[] };

/** Réponse de /api/geo/itineraire, vérifiée ; null si elle ne ressemble pas à ce qu'on attend (détails facultatifs). */
export function lireReponseItineraire(json: unknown): ReponseItineraire | null {
  const racine = objet(json);
  const it = objet(racine?.itineraire);
  const resume = lireResume(racine?.resume);
  if (!it || !resume) return null;
  const points = Array.isArray(it.points) && it.points.length > 1 && it.points.every(estPointGps) ? (it.points as PointGps[]) : null;
  if (!estMode(it.mode) || !points || typeof it.source !== "string") return null;
  return {
    itineraire: { mode: it.mode, points, source: it.source },
    resume,
    troncons: lireTroncons(racine?.troncons),
    manoeuvres: lireManoeuvres(racine?.manoeuvres),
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
