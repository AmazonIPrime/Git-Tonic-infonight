/**
 * Trajet d'une sortie : géométrie et temps de marche. Fonctions pures, source de vérité.
 * Les fonctionnalités (météo par point, eau, verdict, meilleure heure de départ) se construisent dessus.
 */

export type PointGps = { lat: number; lon: number };
export type PointTrajet = PointGps & { altitude: number | null };

/** Rayon moyen de la Terre (UGGI), en mètres. */
export const RAYON_TERRE_M = 6_371_008.8;

export function estPointGps(p: unknown): p is PointGps {
  if (typeof p !== "object" || p === null) return false;
  const { lat, lon } = p as Record<string, unknown>;
  return (
    typeof lat === "number" && typeof lon === "number" &&
    Number.isFinite(lat) && Number.isFinite(lon) &&
    lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180
  );
}

const radians = (deg: number) => (deg * Math.PI) / 180;

/** Distance à vol d'oiseau entre deux points (formule de haversine), en mètres. */
export function distanceMetres(a: PointGps, b: PointGps): number {
  const dLat = radians(b.lat - a.lat);
  const dLon = radians(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * RAYON_TERRE_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Vitesse de marche selon la fonction de randonnée de Tobler (1993), en km/h.
 * pente = dénivelé / distance horizontale (0,1 = 10 % de montée).
 */
export function vitesseToblerKmH(pente: number): number {
  return 6 * Math.exp(-3.5 * Math.abs(pente + 0.05));
}

export type Troncon = {
  depart: PointTrajet;
  arrivee: PointTrajet;
  distanceM: number;
  /** null si une des deux altitudes est inconnue (pente alors supposée nulle). */
  deniveleM: number | null;
  dureeH: number;
};

/**
 * Découpe le trajet en tronçons. facteurVitesse permet de corriger Tobler
 * (charge du sac, sable...) : 1 = vitesse de Tobler telle quelle.
 */
export function troncons(points: readonly PointTrajet[], facteurVitesse = 1): Troncon[] {
  if (!Number.isFinite(facteurVitesse) || facteurVitesse <= 0) throw new RangeError("Le facteur de vitesse doit être strictement positif.");
  const resultat: Troncon[] = [];
  for (let i = 1; i < points.length; i++) {
    const depart = points[i - 1];
    const arrivee = points[i];
    const distanceM = distanceMetres(depart, arrivee);
    const deniveleM =
      depart.altitude === null || arrivee.altitude === null ? null : arrivee.altitude - depart.altitude;
    const pente = distanceM > 0 && deniveleM !== null ? deniveleM / distanceM : 0;
    const vitesse = vitesseToblerKmH(pente) * facteurVitesse;
    resultat.push({ depart, arrivee, distanceM, deniveleM, dureeH: distanceM / 1000 / vitesse });
  }
  return resultat;
}

export type ResumeTrajet = {
  distanceM: number;
  deniveleMonteeM: number;
  deniveleDescenteM: number;
  dureeH: number;
  /** Heure de passage prévue à chaque point, dans l'ordre (le premier = départ). */
  passages: Date[];
  /** Vrai si au moins une altitude manque : durée calculée sans la pente sur ces tronçons. */
  altitudesIncompletes: boolean;
};

export function resumerTrajet(points: readonly PointTrajet[], depart: Date, facteurVitesse = 1): ResumeTrajet {
  const liste = troncons(points, facteurVitesse);
  const passages = points.length > 0 ? [new Date(depart)] : [];
  let dureeH = 0;
  let montee = 0;
  let descente = 0;
  for (const t of liste) {
    dureeH += t.dureeH;
    passages.push(new Date(depart.getTime() + dureeH * 3_600_000));
    if (t.deniveleM !== null && t.deniveleM > 0) montee += t.deniveleM;
    if (t.deniveleM !== null && t.deniveleM < 0) descente -= t.deniveleM;
  }
  return {
    distanceM: liste.reduce((s, t) => s + t.distanceM, 0),
    deniveleMonteeM: montee,
    deniveleDescenteM: descente,
    dureeH,
    passages,
    altitudesIncompletes: points.some((p) => p.altitude === null),
  };
}

/** Bornes de saisie d'un trajet. */
export const MAX_POINTS_TRAJET = 200;
export const MAX_LONGUEUR_NOM = 80;

/** Valide les points envoyés par le formulaire (JSON) : null si invalide. */
export function lirePointsSaisis(json: unknown): PointGps[] | null {
  if (typeof json !== "string") return null;
  let valeur: unknown;
  try {
    valeur = JSON.parse(json);
  } catch {
    return null;
  }
  if (!Array.isArray(valeur) || valeur.length < 2 || valeur.length > MAX_POINTS_TRAJET) return null;
  if (!valeur.every(estPointGps)) return null;
  return valeur.map((p) => ({ lat: p.lat, lon: p.lon }));
}

/** Nom saisi nettoyé, null s'il est vide ou trop long. */
export function lireNom(valeur: unknown): string | null {
  if (typeof valeur !== "string") return null;
  const nom = valeur.trim();
  return nom.length > 0 && nom.length <= MAX_LONGUEUR_NOM ? nom : null;
}
