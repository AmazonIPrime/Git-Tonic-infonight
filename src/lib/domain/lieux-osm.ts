/**
 * Lieux utiles sur un trajet, tirés d'OpenStreetMap (Overpass) : camps, refuges, abris, points d'eau, stations-service,
 * villes et villages. Lecture tolérante des réponses Overpass, typage et libellés français, tuiles fixes du cache,
 * requête Overpass et tri des lieux le long du couloir de la route. Fonctions pures, sans réseau ni base.
 */
import { cumulsMetres, pointLeLong, suivreItineraire } from "@/lib/domain/navigation";
import { estPointGps, RAYON_TERRE_M, type PointGps } from "@/lib/domain/trajet";

export const TYPES_LIEU_OSM = [
  "camping",
  "refuge",
  "abri",
  "eau-potable",
  "point-eau",
  "source",
  "puits",
  "carburant",
  "ville",
  "village",
  "hameau",
] as const;
export type TypeLieuOsm = (typeof TYPES_LIEU_OSM)[number];

/** Libellé français d'un type, affiché aussi comme nom quand le lieu n'en a pas dans OSM. */
export const LIBELLES_LIEU_OSM: Record<TypeLieuOsm, string> = {
  camping: "Camping",
  refuge: "Refuge",
  abri: "Abri",
  "eau-potable": "Point d'eau potable",
  "point-eau": "Point d'eau",
  source: "Source",
  puits: "Puits",
  carburant: "Station-service",
  ville: "Ville",
  village: "Village",
  hameau: "Hameau",
};

/** Types qui sont des points d'eau : leur potabilité est à vérifier sauf mention contraire dans OSM. */
const TYPES_EAU: ReadonlySet<TypeLieuOsm> = new Set(["eau-potable", "point-eau", "source", "puits"]);

export const SOURCE_LIEUX_OSM = "OpenStreetMap";

export type LieuOsm = PointGps & {
  /** Objet OSM : « node/123 », « way/456 » ou « relation/789 ». */
  id: string;
  /** name:fr, sinon name, sinon le libellé français du type. */
  nom: string;
  type: TypeLieuOsm;
  source: typeof SOURCE_LIEUX_OSM;
  /** true : OSM indique de l'eau potable (amenity=drinking_water, ou drinking_water=yes sur le lieu). */
  eauPotable: boolean;
  /**
   * true : point d'eau (puits, source, point d'eau, fontaine marquée non potable) dont OSM ne confirme pas la
   * potabilité. Toujours false pour un lieu qui n'est pas un point d'eau (camp, village, station-service...).
   */
  nonVerifie: boolean;
};

/** Filtres Overpass, dans l'ordre de priorité du typage (un camp avec drinking_water=yes reste un camping). */
const REGLES: readonly { cle: string; valeurs: Partial<Record<string, TypeLieuOsm>> }[] = [
  { cle: "tourism", valeurs: { camp_site: "camping", wilderness_hut: "refuge", alpine_hut: "refuge" } },
  { cle: "amenity", valeurs: { drinking_water: "eau-potable", shelter: "abri", water_point: "point-eau", fuel: "carburant" } },
  { cle: "natural", valeurs: { spring: "source" } },
  { cle: "man_made", valeurs: { water_well: "puits" } },
  { cle: "place", valeurs: { town: "ville", village: "village", hamlet: "hameau" } },
];

type Objet = Record<string, unknown>;
const estObjet = (v: unknown): v is Objet => typeof v === "object" && v !== null && !Array.isArray(v);
const texte = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

/** Type du lieu d'après ses tags OSM (première règle qui correspond), null s'il n'est pas d'un type retenu. */
export function typeDepuisTags(tags: Objet): TypeLieuOsm | null {
  for (const { cle, valeurs } of REGLES) {
    const type = valeurs[texte(tags[cle])];
    if (type) return type;
  }
  return null;
}

function eauDuLieu(type: TypeLieuOsm, tags: Objet): Pick<LieuOsm, "eauPotable" | "nonVerifie"> {
  const mention = texte(tags.drinking_water);
  const eauPotable = mention === "yes" || (type === "eau-potable" && mention !== "no");
  return { eauPotable, nonVerifie: TYPES_EAU.has(type) && !eauPotable };
}

const TYPES_OBJET_OSM = new Set(["node", "way", "relation"]);

/** Position d'un élément : lat/lon d'un nœud, sinon center d'un chemin ou d'une relation (out center). */
function positionElement(e: Objet): PointGps | null {
  const brut = estObjet(e.center) ? e.center : e;
  const point = { lat: brut.lat, lon: brut.lon };
  return estPointGps(point) ? { lat: point.lat, lon: point.lon } : null;
}

/** Un élément Overpass vers un lieu, null s'il est illisible ou d'un type non retenu. */
export function lireElementOverpass(e: unknown): LieuOsm | null {
  if (!estObjet(e) || !estObjet(e.tags) || !TYPES_OBJET_OSM.has(texte(e.type))) return null;
  if (typeof e.id !== "number" || !Number.isSafeInteger(e.id) || e.id <= 0) return null;
  const type = typeDepuisTags(e.tags);
  const point = positionElement(e);
  if (!type || !point) return null;
  const nom = texte(e.tags["name:fr"]) || texte(e.tags.name) || LIBELLES_LIEU_OSM[type];
  return { id: `${texte(e.type)}/${e.id}`, nom, type, lat: point.lat, lon: point.lon, source: SOURCE_LIEUX_OSM, ...eauDuLieu(type, e.tags) };
}

/** Garde le premier lieu de chaque objet OSM. */
export function dedoublonner(lieux: readonly LieuOsm[]): LieuOsm[] {
  const vus = new Set<string>();
  return lieux.filter((l) => !vus.has(l.id) && Boolean(vus.add(l.id)));
}

/**
 * Lieux d'une réponse Overpass (JSON, « out center tags »). Tolérant élément par élément : les entrées illisibles ou
 * d'un type non retenu sont ignorées, les doublons gardés une fois. null si la réponse n'est pas une réponse complète :
 * pas de liste « elements », ou remarque d'erreur (délai ou mémoire dépassés : les éléments seraient partiels).
 */
export function lireReponseOverpass(json: unknown): LieuOsm[] | null {
  if (!estObjet(json) || !Array.isArray(json.elements)) return null;
  if (/error/i.test(texte(json.remark))) return null;
  return dedoublonner(json.elements.map(lireElementOverpass).filter((l): l is LieuOsm => l !== null));
}

const estTypeLieuOsm = (v: unknown): v is TypeLieuOsm => TYPES_LIEU_OSM.includes(v as TypeLieuOsm);

function lireLieuCache(v: unknown): LieuOsm | null {
  if (!estObjet(v)) return null;
  const { id, nom, type, lat, lon, eauPotable, nonVerifie } = v;
  const point = { lat, lon };
  if (typeof id !== "string" || typeof nom !== "string" || !estTypeLieuOsm(type) || !estPointGps(point)) return null;
  if (typeof eauPotable !== "boolean" || typeof nonVerifie !== "boolean") return null;
  return { id, nom, type, lat: point.lat, lon: point.lon, source: SOURCE_LIEUX_OSM, eauPotable, nonVerifie };
}

/** Lieux relus du cache (JSON) : entrées invalides ignorées, liste vide si le texte est illisible. */
export function lireLieuxJson(valeur: unknown): LieuOsm[] {
  if (typeof valeur !== "string") return [];
  try {
    const liste: unknown = JSON.parse(valeur);
    return Array.isArray(liste) ? liste.map(lireLieuCache).filter((l): l is LieuOsm => l !== null) : [];
  } catch {
    return [];
  }
}

/* ---------- Tuiles fixes du cache ---------- */

/** Côté d'une tuile, en degrés (environ 28 km) : grille fixe, une même zone retombe sur les mêmes tuiles. */
export const TAILLE_TUILE_DEG = 0.25;
/** Marge du couloir, bornée : au moins 100 m, au plus 20 km de part et d'autre de la route. */
export const MARGE_MIN_M = 100;
export const MARGE_MAX_M = 20_000;
/** Pas d'échantillonnage de la route pour trouver les tuiles du couloir. */
const PAS_COULOIR_M = 1000;
const METRES_PAR_DEGRE = (RAYON_TERRE_M * Math.PI) / 180;

export type Tuile = { lat: number; lon: number };
export type Boite = { sud: number; ouest: number; nord: number; est: number };

export const cleTuile = (t: Tuile): string => `${t.lat}:${t.lon}`;
export const tuileDe = (p: PointGps): Tuile => ({ lat: Math.floor(p.lat / TAILLE_TUILE_DEG), lon: Math.floor(p.lon / TAILLE_TUILE_DEG) });

export function boiteTuile(t: Tuile): Boite {
  return { sud: t.lat * TAILLE_TUILE_DEG, ouest: t.lon * TAILLE_TUILE_DEG, nord: (t.lat + 1) * TAILLE_TUILE_DEG, est: (t.lon + 1) * TAILLE_TUILE_DEG };
}

export function bornerMarge(margeM: number): number {
  return Number.isFinite(margeM) ? Math.min(MARGE_MAX_M, Math.max(MARGE_MIN_M, margeM)) : MARGE_MIN_M;
}

/** Route utilisable : points valides seulement, un point seul doublé (couloir = disque autour de lui). */
export function routeValide(route: readonly unknown[]): PointGps[] {
  const points = route.filter(estPointGps).map((p) => ({ lat: p.lat, lon: p.lon }));
  return points.length === 1 ? [points[0], points[0]] : points;
}

/** Tuiles touchées par un disque de rayonM autour de p (longitudes corrigées de la latitude). */
function tuilesAutour(p: PointGps, rayonM: number): Tuile[] {
  const dLat = rayonM / METRES_PAR_DEGRE;
  const dLon = dLat / Math.max(0.01, Math.cos((p.lat * Math.PI) / 180));
  const bas = tuileDe({ lat: Math.max(-90, p.lat - dLat), lon: Math.max(-180, p.lon - dLon) });
  const haut = tuileDe({ lat: Math.min(90, p.lat + dLat), lon: Math.min(180, p.lon + dLon) });
  const tuiles: Tuile[] = [];
  for (let lat = bas.lat; lat <= haut.lat; lat++) for (let lon = bas.lon; lon <= haut.lon; lon++) tuiles.push({ lat, lon });
  return tuiles;
}

/**
 * Tuiles qui couvrent le couloir de la route (margeM de part et d'autre), dans l'ordre du trajet, sans doublon.
 * La route est échantillonnée tous les PAS_COULOIR_M et chaque échantillon couvre margeM + un demi-pas : aucun point
 * du couloir n'échappe, même sur un tronçon en diagonale.
 */
export function tuilesCouloir(route: readonly PointGps[], margeM: number): Tuile[] {
  const points = routeValide(route);
  if (points.length === 0) return [];
  const cumuls = cumulsMetres(points);
  const total = cumuls.at(-1) as number;
  const rayon = bornerMarge(margeM) + PAS_COULOIR_M / 2;
  const tuiles = new Map<string, Tuile>();
  const n = Math.ceil(total / PAS_COULOIR_M);
  for (let i = 0; i <= n; i++) {
    for (const t of tuilesAutour(pointLeLong(points, cumuls, Math.min(total, i * PAS_COULOIR_M)), rayon)) tuiles.set(cleTuile(t), t);
  }
  return [...tuiles.values()];
}

/* ---------- Requête Overpass ---------- */

/** Délai annoncé au serveur Overpass, en secondes (le même que le délai réseau côté appli). */
export const DELAI_OVERPASS_S = 25;

const FILTRES_OVERPASS = REGLES.map(({ cle, valeurs }) => {
  const liste = Object.keys(valeurs);
  return liste.length === 1 ? `["${cle}"="${liste[0]}"]` : `["${cle}"~"^(${liste.join("|")})$"]`;
});

const formaterBoite = (b: Boite) => `(${[b.sud, b.ouest, b.nord, b.est].join(",")})`;

/** Requête Overpass QL : tous les lieux retenus dans ces boîtes, nœuds, chemins et relations (centre des surfaces). */
export function requeteOverpass(boites: readonly Boite[]): string {
  const clauses = boites.flatMap((b) => FILTRES_OVERPASS.map((f) => `nwr${f}${formaterBoite(b)};`));
  return `[out:json][timeout:${DELAI_OVERPASS_S}];(${clauses.join("")});out center tags;`;
}

/** Range les lieux reçus par tuile (selon leur position) ; chaque tuile demandée a sa liste, vide s'il n'y a rien. */
export function rangerParTuile(lieux: readonly LieuOsm[], tuiles: readonly Tuile[]): Map<string, LieuOsm[]> {
  const parTuile = new Map<string, LieuOsm[]>(tuiles.map((t) => [cleTuile(t), []]));
  for (const l of lieux) parTuile.get(cleTuile(tuileDe(l)))?.push(l);
  return parTuile;
}

/* ---------- Couloir ---------- */

export type LieuCouloir = LieuOsm & {
  /** Distance le long de la route, du départ au point de la route le plus proche du lieu. */
  distanceDepuisDepartM: number;
  /** Distance entre le lieu et la route. */
  ecartRouteM: number;
};

/**
 * Lieux à moins de margeM de la route, classés du départ vers l'arrivée. Écart exact : le seuil de suivi vaut la marge
 * (au moins MARGE_MIN_M, au-dessus du seuil minimal de la navigation), donc le premier passage sous le seuil est trouvé.
 */
export function lieuxDansCouloir(route: readonly PointGps[], lieux: readonly LieuOsm[], margeM: number): LieuCouloir[] {
  const points = routeValide(route);
  if (points.length === 0) return [];
  const marge = bornerMarge(margeM);
  const cumuls = cumulsMetres(points);
  return dedoublonner(lieux)
    .map((l) => {
      const etat = suivreItineraire(points, l, { precisionM: marge / 2, cumuls });
      return { ...l, distanceDepuisDepartM: etat.distanceParcourueM, ecartRouteM: etat.ecartM };
    })
    .filter((l) => l.ecartRouteM <= marge)
    .sort((a, b) => a.distanceDepuisDepartM - b.distanceDepuisDepartM || a.ecartRouteM - b.ecartRouteM);
}
