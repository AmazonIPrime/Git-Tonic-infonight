/**
 * Découpage d'un long trajet en journées de marche, puis choix d'un lieu réel pour chaque arrêt du soir.
 * Fonctions pures, sans réseau : les lieux candidats (camps, abris, eau, villages OSM) sont fournis par la couche
 * de données, jamais inventés ici. Faute de lieu, l'arrêt est un bivouac au point de coupe, signalé comme tel.
 *
 * Temps de marche : la formule de Tobler de trajet.ts (troncons), réutilisée telle quelle.
 */
import { creerEtape, estDoublon, MAX_ETAPES, MAX_LONGUEUR_NOM_ETAPE, surUneExtremite, type Etape } from "@/lib/domain/etapes";
import { cumulsMetres } from "@/lib/domain/navigation";
import type { TypeLieuOsm } from "@/lib/domain/lieux-osm";
import { distanceMetres, estPointGps, troncons, type PointGps, type PointTrajet, type Troncon } from "@/lib/domain/trajet";

/** Heures de marche par jour : 6 par défaut, bornées entre 2 et 10. */
export const HEURES_PAR_JOUR_DEFAUT = 6;
export const HEURES_PAR_JOUR_MIN = 2;
export const HEURES_PAR_JOUR_MAX = 10;
/** Kilomètres par jour quand l'explorateur en fixe un plafond : bornés entre 5 et 80. */
export const KM_PAR_JOUR_MIN = 5;
export const KM_PAR_JOUR_MAX = 80;
/**
 * Règle de planification (réglable, pas une donnée physiologique) : avec la pause aux heures chaudes, on retire
 * 2 h de marche au budget du jour, sans descendre sous HEURES_PAR_JOUR_MIN.
 */
export const REDUCTION_PAUSE_CHALEUR_H = 2;
/** Une dernière journée de moins de 25 % d'une journée pleine est rattachée à la précédente. */
export const FRACTION_DERNIER_JOUR_MIN = 0.25;
/** Fenêtre d'arrêt : 15 % de la journée avant et après le point de coupe. */
export const FRACTION_FENETRE = 0.15;
/** Détour aller-retour maximal pour rejoindre un lieu depuis la route. */
export const DETOUR_MAX_M = 2000;
/** Écarts de détour plus petits que ce pas sont ignorés au classement (tracé et GPS ne sont pas plus précis). */
export const PAS_DETOUR_M = 100;

/**
 * Vitesse plancher d'un tronçon, en km/h. Tobler tombe à 0 (durée infinie) sur une pente aberrante, par exemple un
 * saut d'altitude d'un relevé : sans plancher, la journée ne se remplirait jamais et le découpage ne finirait pas.
 */
export const VITESSE_MIN_KMH = 0.5;

/** Tolérance de calcul : une journée qui tombe pile sur la limite ne crée pas de journée vide. */
const EPSILON = 1e-9;

export type OptionsDecoupage = { maxHeuresParJour?: number; maxKmParJour?: number; pauseChaleur?: boolean };
/** Budget réel d'une journée : heures de marche, et kilomètres si l'explorateur en a fixé. */
export type Limites = { heures: number; km: number | null };

export type Journee = {
  /** Numéro du jour, à partir de 1. */
  index: number;
  debutM: number;
  finM: number;
  distanceM: number;
  /** Temps de marche seul (Tobler), pauses non comprises. */
  dureeH: number;
  deniveleMonteeM: number;
  deniveleDescenteM: number;
};

export type Coupe = {
  /** Numéro du jour qui se termine à cette coupe (à partir de 1). */
  jour: number;
  distanceDepuisDepartM: number;
  point: PointGps;
  /** Indice du point du trajet qui commence le tronçon contenant la coupe. */
  indexPoint: number;
  /** Portion de route [début, fin], en mètres depuis le départ, où l'on accepte de s'arrêter. */
  fenetreM: [number, number];
};

export type Decoupage = {
  journees: Journee[];
  coupes: Coupe[];
  limites: Limites;
  /** Vrai si au moins une altitude manque : pente supposée nulle sur ces tronçons. */
  altitudesIncompletes: boolean;
};

const borner = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const nombreFini = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Budget d'une journée d'après les options (valeurs absentes ou invalides : défaut ; hors bornes : ramenées). */
export function limitesJournee(options: OptionsDecoupage = {}): Limites {
  const demandees = nombreFini(options.maxHeuresParJour) ? options.maxHeuresParJour : HEURES_PAR_JOUR_DEFAUT;
  const heures = borner(demandees, HEURES_PAR_JOUR_MIN, HEURES_PAR_JOUR_MAX);
  const km = options.maxKmParJour;
  return {
    heures: options.pauseChaleur === true ? Math.max(HEURES_PAR_JOUR_MIN, heures - REDUCTION_PAUSE_CHALEUR_H) : heures,
    km: nombreFini(km) && km > 0 ? borner(km, KM_PAR_JOUR_MIN, KM_PAR_JOUR_MAX) : null,
  };
}

/** Part d'une journée pleine qu'occupe cette journée : la plus contraignante des deux limites. */
function fractionJournee(j: Pick<Journee, "dureeH" | "distanceM">, limites: Limites): number {
  const parKm = limites.km === null ? 0 : j.distanceM / (limites.km * 1000);
  return Math.max(j.dureeH / limites.heures, parKm);
}

/** Tronçons du trajet, chaque durée plafonnée par VITESSE_MIN_KMH (jamais infinie ni NaN). */
function tronconsMarche(points: readonly PointTrajet[]): Troncon[] {
  return troncons(points).map((t) => {
    const maxH = t.distanceM / 1000 / VITESSE_MIN_KMH;
    return Number.isFinite(t.dureeH) && t.dureeH <= maxH ? t : { ...t, dureeH: maxH };
  });
}

/** Point situé à la fraction t (0 à 1) du segment a → b. */
function interpoler(a: PointGps, b: PointGps, t: number): PointGps {
  return { lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t };
}

/** Journée en cours de construction et coupes déjà posées. */
type Etat = { limites: Limites; journees: Journee[]; coupes: Omit<Coupe, "fenetreM">[]; jour: Journee };

const nouvelleJournee = (index: number, debutM: number): Journee => ({
  index,
  debutM,
  finM: debutM,
  distanceM: 0,
  dureeH: 0,
  deniveleMonteeM: 0,
  deniveleDescenteM: 0,
});

/** Ajoute à la journée la part [f0, f1] du tronçon t (distance, durée et dénivelé au prorata). */
function ajouterPart(jour: Journee, t: Troncon, f0: number, f1: number): void {
  const part = f1 - f0;
  jour.distanceM += t.distanceM * part;
  jour.finM = jour.debutM + jour.distanceM;
  jour.dureeH += t.dureeH * part;
  const d = (t.deniveleM ?? 0) * part;
  if (d > 0) jour.deniveleMonteeM += d;
  else jour.deniveleDescenteM -= d;
}

/** Part du reste du tronçon (de f0 à la fin) qui tient encore dans la journée : 1 si tout tient. */
function partQuiTient(etat: Etat, t: Troncon, f0: number): number {
  const resteH = t.dureeH * (1 - f0);
  const resteM = t.distanceM * (1 - f0);
  const capH = etat.limites.heures - etat.jour.dureeH;
  const capM = etat.limites.km === null ? Infinity : etat.limites.km * 1000 - etat.jour.distanceM;
  if (resteH <= capH + EPSILON && resteM <= capM + EPSILON) return 1;
  return Math.min(resteH > 0 ? capH / resteH : 1, resteM > 0 ? capM / resteM : 1);
}

/** Parcourt un tronçon : il peut contenir plusieurs coupes s'il est plus long qu'une journée. */
function parcourirTroncon(etat: Etat, t: Troncon, i: number): void {
  let f0 = 0;
  for (;;) {
    const k = partQuiTient(etat, t, f0);
    if (k >= 1) {
      ajouterPart(etat.jour, t, f0, 1);
      return;
    }
    const f1 = f0 + k * (1 - f0);
    ajouterPart(etat.jour, t, f0, f1);
    etat.journees.push(etat.jour);
    etat.coupes.push({ jour: etat.jour.index, distanceDepuisDepartM: etat.jour.finM, point: interpoler(t.depart, t.arrivee, f1), indexPoint: i });
    etat.jour = nouvelleJournee(etat.jour.index + 1, etat.jour.finM);
    f0 = f1;
  }
}

/** Rattache la dernière journée à la précédente si elle est trop courte (sa coupe disparaît). */
function fusionnerDernierJour(etat: Etat): void {
  const derniere = etat.journees.at(-1);
  const avant = etat.journees.at(-2);
  if (!derniere || !avant || fractionJournee(derniere, etat.limites) >= FRACTION_DERNIER_JOUR_MIN) return;
  avant.finM = derniere.finM;
  avant.distanceM += derniere.distanceM;
  avant.dureeH += derniere.dureeH;
  avant.deniveleMonteeM += derniere.deniveleMonteeM;
  avant.deniveleDescenteM += derniere.deniveleDescenteM;
  etat.journees.pop();
  etat.coupes.pop();
}

/** Fenêtre de chaque coupe : ± 15 % de la journée qui s'y termine, sans déborder sur les coupes voisines. */
function avecFenetres(coupes: readonly Omit<Coupe, "fenetreM">[], journees: readonly Journee[], totalM: number): Coupe[] {
  return coupes.map((c, k) => {
    const demi = journees[k].distanceM * FRACTION_FENETRE;
    const min = Math.max(c.distanceDepuisDepartM - demi, k > 0 ? coupes[k - 1].distanceDepuisDepartM : 0);
    const max = Math.min(c.distanceDepuisDepartM + demi, k < coupes.length - 1 ? coupes[k + 1].distanceDepuisDepartM : totalM);
    return { ...c, fenetreM: [min, max] };
  });
}

/**
 * Découpe le trajet en journées de marche : on cumule la durée de Tobler tronçon par tronçon et on coupe dès que
 * la journée atteint sa limite (heures, et kilomètres si fixés), au besoin au milieu d'un tronçon. Une dernière
 * journée trop courte est rattachée à la précédente (qui dépasse alors un peu sa limite). Trajet d'une journée :
 * aucune coupe. Moins de deux points : rien.
 */
export function decouperTrajet(points: readonly PointTrajet[], options: OptionsDecoupage = {}): Decoupage {
  const limites = limitesJournee(options);
  const altitudesIncompletes = points.some((p) => p.altitude === null);
  if (points.length < 2) return { journees: [], coupes: [], limites, altitudesIncompletes };
  const etat: Etat = { limites, journees: [], coupes: [], jour: nouvelleJournee(1, 0) };
  tronconsMarche(points).forEach((t, i) => parcourirTroncon(etat, t, i));
  if (etat.jour.distanceM > 0 || etat.journees.length === 0) etat.journees.push(etat.jour);
  else etat.coupes.pop();
  fusionnerDernierJour(etat);
  const totalM = etat.journees.at(-1)?.finM ?? 0;
  return { journees: etat.journees, coupes: avecFenetres(etat.coupes, etat.journees, totalM), limites, altitudesIncompletes };
}

/* ---------- Choix d'un lieu pour chaque arrêt ---------- */

/**
 * Types de lieux retenus pour un arrêt et leur priorité (0 = la meilleure). Mêmes identifiants que la couche OSM
 * (lieux-osm) ; un type absent de cette liste n'est jamais proposé.
 */
export const PRIORITE_TYPE_LIEU = {
  camping: 0,
  refuge: 0,
  abri: 0,
  "eau-potable": 1,
  "point-eau": 2,
  source: 2,
  puits: 2,
  ville: 3,
  village: 3,
  hameau: 3,
  carburant: 4,
} as const satisfies Record<TypeLieuOsm, number>;
export type TypeLieu = keyof typeof PRIORITE_TYPE_LIEU;

export const LIBELLES_TYPE_LIEU: Record<TypeLieu, string> = {
  camping: "camping",
  refuge: "refuge",
  abri: "abri",
  "eau-potable": "point d'eau signalé potable",
  "point-eau": "point d'eau",
  source: "source",
  puits: "puits",
  ville: "ville",
  village: "village",
  hameau: "hameau",
  carburant: "station-service",
};

/**
 * Points d'eau : toujours signalés non vérifiés, quoi qu'en dise la source. Une mention « potable » d'OpenStreetMap
 * est une saisie de contributeur, jamais une garantie : dans le désert, on ne la présente pas comme sûre.
 */
const EAU: ReadonlySet<TypeLieu> = new Set<TypeLieu>(["eau-potable", "point-eau", "source", "puits"]);

export type CandidatLieu = { id: string; nom: string; type: string; lat: number; lon: number; source: string; nonVerifie?: boolean };

export type ChoixLieu = {
  candidat: CandidatLieu;
  type: TypeLieu;
  /** Distance du lieu à la route (dans la fenêtre), en mètres. */
  distanceRouteM: number;
  /** Aller-retour depuis la route. */
  detourM: number;
  /** Position sur la route du point le plus proche du lieu, en mètres depuis le départ. */
  positionM: number;
  /** Écart entre cette position et la coupe idéale. */
  ecartCoupeM: number;
  nonVerifie: boolean;
  /** Explication lisible, ex. « camping à 600 m de la route, km 41 ». */
  raison: string;
};

export function estTypeLieu(type: string): type is TypeLieu {
  return Object.hasOwn(PRIORITE_TYPE_LIEU, type);
}

/** Paramètre (non borné) de la projection de p sur la droite a → b, en projection plane locale. */
function parametreProjection(a: PointGps, b: PointGps, p: PointGps): number {
  const k = Math.cos((a.lat * Math.PI) / 180);
  const bx = (b.lon - a.lon) * k;
  const by = b.lat - a.lat;
  const longueur2 = bx * bx + by * by;
  if (longueur2 === 0) return 0;
  return ((p.lon - a.lon) * k * bx + (p.lat - a.lat) * by) / longueur2;
}

type Projection = { distanceM: number; positionM: number };

/** Point de la portion de route [min, max] le plus proche de p (la route ailleurs est ignorée : aller-retour). */
function projeterDansFenetre(p: PointGps, route: readonly PointGps[], cumul: readonly number[], [min, max]: readonly [number, number]): Projection | null {
  let meilleure: Projection | null = null;
  for (let i = 0; i < route.length - 1; i++) {
    const longueur = cumul[i + 1] - cumul[i];
    if (cumul[i + 1] < min || cumul[i] > max) continue;
    const tMin = longueur > 0 ? Math.max(0, (min - cumul[i]) / longueur) : 0;
    const tMax = longueur > 0 ? Math.min(1, (max - cumul[i]) / longueur) : 0;
    const t = borner(parametreProjection(route[i], route[i + 1], p), tMin, tMax);
    const distanceM = distanceMetres(p, interpoler(route[i], route[i + 1], t));
    if (!meilleure || distanceM < meilleure.distanceM) meilleure = { distanceM, positionM: cumul[i] + t * longueur };
  }
  return meilleure;
}

/** « 600 m », « 1,2 km » : distances arrondies, lisibles. */
export function distanceLisible(m: number): string {
  if (m < 1000) return `${Math.round(m / 10) * 10} m`;
  return `${(m / 1000).toFixed(1).replace(".", ",")} km`;
}

const kmLisible = (m: number) => `km ${Math.round(m / 1000)}`;

function raisonChoix(type: TypeLieu, distanceM: number, positionM: number, nonVerifie: boolean): string {
  const ou = distanceM < 50 ? "au bord de la route" : `à ${distanceLisible(distanceM)} de la route`;
  let doute = "";
  if (nonVerifie) doute = EAU.has(type) ? ", eau non vérifiée" : ", non vérifié";
  return `${LIBELLES_TYPE_LIEU[type]} ${ou}, ${kmLisible(positionM)}${doute}`;
}

/** Évalue un candidat pour cette coupe : null s'il est invalide, d'un type non retenu ou trop loin de la route. */
function evaluer(c: CandidatLieu, coupe: Coupe, route: readonly PointGps[], cumul: readonly number[], detourMaxM: number): ChoixLieu | null {
  if (!estTypeLieu(c.type) || !estPointGps(c) || c.nom.trim() === "") return null;
  const projection = projeterDansFenetre(c, route, cumul, coupe.fenetreM);
  if (!projection || 2 * projection.distanceM > detourMaxM) return null;
  const nonVerifie = c.nonVerifie === true || EAU.has(c.type);
  return {
    candidat: c,
    type: c.type,
    distanceRouteM: projection.distanceM,
    detourM: 2 * projection.distanceM,
    positionM: projection.positionM,
    ecartCoupeM: Math.abs(projection.positionM - coupe.distanceDepuisDepartM),
    nonVerifie,
    raison: raisonChoix(c.type, projection.distanceM, projection.positionM, nonVerifie),
  };
}

/** Ordre de préférence : type, puis détour (au pas de 100 m), puis proximité de la coupe idéale, puis identifiant. */
function comparer(a: ChoixLieu, b: ChoixLieu): number {
  return (
    PRIORITE_TYPE_LIEU[a.type] - PRIORITE_TYPE_LIEU[b.type] ||
    Math.round(a.detourM / PAS_DETOUR_M) - Math.round(b.detourM / PAS_DETOUR_M) ||
    a.ecartCoupeM - b.ecartCoupeM ||
    (a.candidat.id < b.candidat.id ? -1 : Number(a.candidat.id > b.candidat.id))
  );
}

export type OptionsLieu = { detourMaxM?: number };

/**
 * Meilleur lieu réel pour s'arrêter à cette coupe : sur la portion de route de la fenêtre, à un détour aller-retour
 * d'au plus 2 km (par défaut). Priorité : camping, refuge ou abri, puis eau signalée potable, puis point d'eau, source ou puits
 * (eau toujours non vérifiée), puis ville, village ou hameau, puis station-service ; ensuite le plus petit détour, puis le plus près de la
 * coupe idéale. null si aucun candidat ne convient.
 */
export function choisirLieuEtape(coupe: Coupe, candidats: readonly CandidatLieu[], route: readonly PointGps[], options: OptionsLieu = {}): ChoixLieu | null {
  if (route.length < 2) return null;
  const detourMaxM = nombreFini(options.detourMaxM) && options.detourMaxM >= 0 ? options.detourMaxM : DETOUR_MAX_M;
  const cumul = cumulsMetres(route);
  let meilleur: ChoixLieu | null = null;
  for (const c of candidats) {
    const choix = evaluer(c, coupe, route, cumul, detourMaxM);
    if (choix && (!meilleur || comparer(choix, meilleur) < 0)) meilleur = choix;
  }
  return meilleur;
}

/* ---------- Étapes proposées ---------- */

export type EtapeDecoupee = Etape & {
  /** Numéro du jour qui se termine à cette étape. */
  jour: number;
  /** Vrai si aucun lieu connu ne convient : bivouac au point de coupe. */
  sansLieu: boolean;
  choix: ChoixLieu | null;
  raison: string;
};

export type EtapesProposees = { etapes: EtapeDecoupee[]; avertissement: string | null };

/** Nom réel ramené à la longueur permise d'une étape (coupé proprement, avec « … »). */
export function nomEtapeLieu(nom: string): string {
  const propre = nom.replaceAll(/\s+/g, " ").trim();
  return propre.length <= MAX_LONGUEUR_NOM_ETAPE ? propre : `${propre.slice(0, MAX_LONGUEUR_NOM_ETAPE - 1).trimEnd()}…`;
}

/** Étape d'un lieu choisi, null si elle doublonne une étape déjà posée ou tombe sur le départ ou l'arrivée. */
function etapeLieu(choix: ChoixLieu, coupe: Coupe, deja: readonly Etape[], route: readonly PointGps[]): EtapeDecoupee | null {
  const creee = creerEtape({ lat: choix.candidat.lat, lon: choix.candidat.lon, nom: nomEtapeLieu(choix.candidat.nom) });
  if (!creee.ok || estDoublon(deja, creee.etape) || surUneExtremite(creee.etape, route[0], route.at(-1) ?? null)) return null;
  return { ...creee.etape, jour: coupe.jour, sansLieu: false, choix, raison: choix.raison };
}

function etapeBivouac(coupe: Coupe): EtapeDecoupee {
  const creee = creerEtape({ ...coupe.point, nom: `Bivouac, ${kmLisible(coupe.distanceDepuisDepartM)}` });
  if (!creee.ok) throw new RangeError("Point de coupe invalide.");
  const [min, max] = coupe.fenetreM;
  const raison = `aucun lieu connu près de la route entre le ${kmLisible(min)} et le ${kmLisible(max)} : bivouac au point de coupe`;
  return { ...creee.etape, jour: coupe.jour, sansLieu: true, choix: null, raison };
}

/** Lieu pour une coupe, en écartant ceux déjà pris ou impossibles à poser ; bivouac s'il n'en reste aucun. */
function etapePourCoupe(coupe: Coupe, candidats: readonly CandidatLieu[], deja: readonly Etape[], route: readonly PointGps[], options: OptionsLieu): EtapeDecoupee {
  let restants = candidats;
  for (;;) {
    const choix = choisirLieuEtape(coupe, restants, route, options);
    if (!choix) return etapeBivouac(coupe);
    const etape = etapeLieu(choix, coupe, deja, route);
    if (etape) return etape;
    restants = restants.filter((c) => c.id !== choix.candidat.id);
  }
}

/**
 * Étapes à proposer : pour chaque coupe, le meilleur lieu réel (jamais deux fois le même), sinon un bivouac
 * « Bivouac, km 42 » au point de coupe (sansLieu). Au plus MAX_ETAPES : au-delà, les premières sont gardées et
 * l'avertissement le dit.
 */
export function etapesDepuisDecoupage(decoupage: Decoupage, candidats: readonly CandidatLieu[], route: readonly PointGps[], options: OptionsLieu = {}): EtapesProposees {
  const coupes = decoupage.coupes.slice(0, MAX_ETAPES);
  const etapes: EtapeDecoupee[] = [];
  for (const coupe of coupes) {
    const pris = new Set(etapes.map((e) => e.choix?.candidat.id));
    etapes.push(etapePourCoupe(coupe, candidats.filter((c) => !pris.has(c.id)), etapes, route, options));
  }
  const avertissement =
    decoupage.coupes.length > MAX_ETAPES
      ? `${decoupage.journees.length} jours de marche : il faudrait ${decoupage.coupes.length} étapes, ${MAX_ETAPES} au plus. Seules les ${MAX_ETAPES} premières sont posées, coupez la sortie en deux.`
      : null;
  return { etapes, avertissement };
}

/**
 * Journées recalées sur les arrêts réellement posés. Un lieu peut être à quelques kilomètres de la coupe idéale
 * (dans sa fenêtre) : la journée qui s'y termine fait alors cette distance, pas celle de la coupe. Les coupes sans
 * étape posée (au-delà de MAX_ETAPES) gardent leur position. Distance, durée de Tobler et dénivelé sont recalculés
 * sur la route entre deux arrêts.
 */
export function journeesAuxEtapes(decoupage: Decoupage, etapes: readonly EtapeDecoupee[], points: readonly PointTrajet[]): Journee[] {
  if (decoupage.coupes.length === 0) return decoupage.journees;
  const totalM = decoupage.journees.at(-1)?.finM ?? 0;
  const limites: number[] = [0];
  decoupage.coupes.forEach((c, k) => {
    const position = etapes[k]?.choix?.positionM ?? c.distanceDepuisDepartM;
    limites.push(borner(position, limites[k], totalM));
  });
  limites.push(totalM);
  const liste = tronconsMarche(points);
  return limites.slice(1).map((finM, k) => {
    const jour = nouvelleJournee(k + 1, limites[k]);
    let cumulM = 0;
    for (const t of liste) {
      const f0 = t.distanceM > 0 ? borner((limites[k] - cumulM) / t.distanceM, 0, 1) : 0;
      const f1 = t.distanceM > 0 ? borner((finM - cumulM) / t.distanceM, 0, 1) : 0;
      if (f1 > f0) ajouterPart(jour, t, f0, f1);
      cumulM += t.distanceM;
    }
    jour.finM = finM;
    return jour;
  });
}
