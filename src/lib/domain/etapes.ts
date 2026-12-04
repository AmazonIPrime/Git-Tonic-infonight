/**
 * Étapes d'un trajet : points de passage entre le départ et l'arrivée. Fonctions pures et immuables, sans réseau.
 * Une étape a un identifiant DÉRIVÉ de ses coordonnées (jamais tiré au hasard, jamais stocké) : il survit au
 * rechargement depuis l'URL ou la base, donc les clés React et le focus ne sautent pas.
 */
import { lirePointParam } from "@/lib/domain/itineraire";
import { distanceMetres, estPointGps, type PointGps } from "@/lib/domain/trajet";

export type Etape = PointGps & { id: string; nom: string };
/** Ce que l'explorateur choisit : un point et un nom. L'identifiant est calculé à l'ajout. */
export type NouvelleEtape = PointGps & { nom: string };

export const MAX_ETAPES = 8;
export const MAX_LONGUEUR_NOM_ETAPE = 60;
/** Deux étapes à moins de 10 m l'une de l'autre sont le même endroit. */
export const ECART_MIN_ETAPES_M = 10;
/** Séparateurs du paramètre d'URL « lat,lon,nom|lat,lon,nom » (le nom est encodé, il ne les contient jamais). */
const SEPARATEUR_ETAPES = "|";
const SEPARATEUR_CHAMPS = ",";

export type RaisonRefus = "point" | "nom" | "maximum" | "doublon" | "extremite" | "introuvable";
export type ResultatEtapes = { ok: true; etapes: Etape[] } | { ok: false; raison: RaisonRefus; message: string };

/** Messages courts, lisibles par quelqu'un d'épuisé. */
export const MESSAGES_REFUS: Record<RaisonRefus, string> = {
  point: "Position de l'étape invalide.",
  nom: `Nom vide ou trop long (${MAX_LONGUEUR_NOM_ETAPE} caractères au plus).`,
  maximum: `${MAX_ETAPES} étapes au maximum.`,
  doublon: "Une étape existe déjà à cet endroit.",
  extremite: "Trop près du départ ou de l'arrivée.",
  introuvable: "Étape introuvable.",
};

const refus = (raison: RaisonRefus): ResultatEtapes => ({ ok: false, raison, message: MESSAGES_REFUS[raison] });

/** Précision des coordonnées d'une étape : 6 décimales (environ 10 cm), celle de l'URL. */
const DECIMALES = 6;
const ECHELLE = 10 ** DECIMALES;

/** Coordonnée arrondie à 6 décimales, zéro toujours positif : l'URL et la base relisent exactement ce nombre. */
function arrondir(valeur: number): number {
  return Math.round(valeur * ECHELLE) / ECHELLE + 0;
}

/** Coordonnée écrite à 6 décimales, après arrondi (même texte avant et après un aller-retour par l'URL). */
function ecrire(valeur: number): string {
  return arrondir(valeur).toFixed(DECIMALES);
}

/**
 * Identifiant stable : les coordonnées telles qu'écrites dans l'URL, uniques puisque les doublons à 10 m sont
 * refusés. Il ne change pas après un aller-retour par l'URL ou la base.
 */
export function idEtape(p: PointGps): string {
  return `${ecrire(p.lat)},${ecrire(p.lon)}`;
}

/** Nom nettoyé (espaces réduits), null s'il est vide ou trop long. */
export function nettoyerNomEtape(valeur: unknown): string | null {
  if (typeof valeur !== "string") return null;
  const nom = valeur.replaceAll(/\s+/g, " ").trim();
  return nom.length > 0 && nom.length <= MAX_LONGUEUR_NOM_ETAPE ? nom : null;
}

export type EtapeCreee = { ok: true; etape: Etape } | { ok: false; raison: "point" | "nom" };

/** Étape validée (point GPS réel et nom correct), ou la raison du refus. */
export function creerEtape(candidat: unknown): EtapeCreee {
  if (!estPointGps(candidat)) return { ok: false, raison: "point" };
  const nom = nettoyerNomEtape((candidat as { nom?: unknown }).nom);
  if (nom === null) return { ok: false, raison: "nom" };
  const point = { lat: arrondir(candidat.lat), lon: arrondir(candidat.lon) };
  return { ok: true, etape: { id: idEtape(point), ...point, nom } };
}

/** Vrai si p tombe à moins de ECART_MIN_ETAPES_M d'une des étapes (sauf celle d'identifiant ignore). */
export function estDoublon(liste: readonly Etape[], p: PointGps, ignore?: string): boolean {
  return liste.some((e) => e.id !== ignore && distanceMetres(e, p) < ECART_MIN_ETAPES_M);
}

/** Allongement du trajet quand on passe par e entre prec et suiv. */
function surcout(prec: PointGps, e: PointGps, suiv: PointGps): number {
  return distanceMetres(prec, e) + distanceMetres(e, suiv) - distanceMetres(prec, suiv);
}

/**
 * Position d'insertion (0 = juste après le départ) qui allonge le moins le trajet. À égalité, la première.
 * Départ ou arrivée inconnus (GPS en attente) : on ajoute à la fin, l'ordre se corrige ensuite à la main.
 */
export function meilleurePosition(liste: readonly Etape[], p: PointGps, depart: PointGps | null, arrivee: PointGps | null): number {
  if (!depart || !arrivee) return liste.length;
  const chaine: PointGps[] = [depart, ...liste, arrivee];
  let meilleure = 0;
  let cout = Infinity;
  for (let i = 0; i < chaine.length - 1; i++) {
    const c = surcout(chaine[i], p, chaine[i + 1]);
    if (c < cout) {
      cout = c;
      meilleure = i;
    }
  }
  return meilleure;
}

/** Vrai si p tombe à moins de ECART_MIN_ETAPES_M du départ ou de l'arrivée connus (le tronçon serait nul). */
export function surUneExtremite(p: PointGps, depart: PointGps | null, arrivee: PointGps | null): boolean {
  return [depart, arrivee].some((x) => x !== null && distanceMetres(x, p) < ECART_MIN_ETAPES_M);
}

/**
 * Ajoute une étape là où elle fait le plus court détour. Refuse : point ou nom invalide, maximum atteint, doublon,
 * étape posée sur le départ ou l'arrivée.
 */
export function ajouterEtape(
  liste: readonly Etape[],
  nouvelle: NouvelleEtape,
  depart: PointGps | null,
  arrivee: PointGps | null,
): ResultatEtapes {
  const creee = creerEtape(nouvelle);
  if (!creee.ok) return refus(creee.raison);
  const { etape } = creee;
  if (liste.length >= MAX_ETAPES) return refus("maximum");
  if (estDoublon(liste, etape)) return refus("doublon");
  if (surUneExtremite(etape, depart, arrivee)) return refus("extremite");
  const position = meilleurePosition(liste, etape, depart, arrivee);
  return { ok: true, etapes: [...liste.slice(0, position), etape, ...liste.slice(position)] };
}

/** Déplace l'étape de l'index de à l'index vers ; hors bornes, la liste reste telle quelle. */
export function deplacerEtape(liste: readonly Etape[], de: number, vers: number): Etape[] {
  const dansLaListe = (i: number) => Number.isInteger(i) && i >= 0 && i < liste.length;
  if (!dansLaListe(de) || !dansLaListe(vers) || de === vers) return [...liste];
  const copie = [...liste];
  const [etape] = copie.splice(de, 1);
  copie.splice(vers, 0, etape);
  return copie;
}

export function retirerEtape(liste: readonly Etape[], id: string): Etape[] {
  return liste.filter((e) => e.id !== id);
}

/** Renomme une étape (même identifiant, même place). Refuse un nom invalide ou une étape inconnue. */
export function renommerEtape(liste: readonly Etape[], id: string, nom: string): ResultatEtapes {
  const propre = nettoyerNomEtape(nom);
  if (propre === null) return refus("nom");
  if (!liste.some((e) => e.id === id)) return refus("introuvable");
  return { ok: true, etapes: liste.map((e) => (e.id === id ? { ...e, nom: propre } : e)) };
}

/** Points de passage dans l'ordre : départ, étapes, arrivée (ce qu'on envoie au calcul d'itinéraire). */
export function pointsDePassage(depart: PointGps, etapes: readonly Etape[], arrivee: PointGps): PointGps[] {
  return [depart, ...etapes, arrivee].map((p) => ({ lat: p.lat, lon: p.lon }));
}

export type Segment = { de: PointGps; a: PointGps; distanceVolOiseauM: number };

/** Tronçons départ → étape 1 → … → arrivée, avec leur distance à vol d'oiseau. */
export function segments(depart: PointGps, etapes: readonly Etape[], arrivee: PointGps): Segment[] {
  const points = pointsDePassage(depart, etapes, arrivee);
  return points.slice(1).map((a, i) => ({ de: points[i], a, distanceVolOiseauM: distanceMetres(points[i], a) }));
}

/** Longueur à vol d'oiseau en passant par les étapes : la référence d'un détour raisonnable. */
export function longueurVolOiseau(depart: PointGps, etapes: readonly Etape[], arrivee: PointGps): number {
  return segments(depart, etapes, arrivee).reduce((s, t) => s + t.distanceVolOiseauM, 0);
}

/** Étape d'une coupe : coût cumulé jusqu'à l'indice i et indice retenu pour l'étape précédente. */
type Coupe = { cout: number; precedent: number };

/**
 * Pour chaque indice i du tracé, le meilleur coût en coupant l'étape à i, sachant les coupes précédentes à un
 * indice inférieur ou égal (minimum préfixe : O(n) par étape). À égalité, l'indice le plus petit.
 */
function couches(trace: readonly PointGps[], etape: PointGps, avant: readonly Coupe[] | null): Coupe[] {
  const couche: Coupe[] = [];
  let meilleur = 0;
  for (let i = 0; i < trace.length; i++) {
    if (avant && avant[i].cout < avant[meilleur].cout) meilleur = i;
    const base = avant ? avant[meilleur].cout : 0;
    couche.push({ cout: base + distanceMetres(trace[i], etape), precedent: meilleur });
  }
  return couche;
}

/** Indice du plus petit coût (le premier à égalité). */
function indiceMinimal(couche: readonly Coupe[]): number {
  let meilleur = 0;
  for (let i = 1; i < couche.length; i++) if (couche[i].cout < couche[meilleur].cout) meilleur = i;
  return meilleur;
}

/**
 * Coupe un tracé complet en tronçons, une coupe par étape. Les coupes avancent sur le tracé (jamais de retour en
 * arrière) et minimisent la somme des écarts étape-tracé : sur un aller-retour par la même piste, la première
 * étape reste sur l'aller quand les suivantes l'exigent, même si le retour passe plus près. Le point de coupe appartient aux deux tronçons
 * voisins. Sans étape : un seul tronçon.
 */
export function couperAuxEtapes(trace: readonly PointGps[], etapes: readonly PointGps[]): PointGps[][] {
  const coupes: number[] = etapes.map(() => 0);
  if (trace.length > 0 && etapes.length > 0) {
    const table: Coupe[][] = [];
    for (const etape of etapes) table.push(couches(trace, etape, table.at(-1) ?? null));
    let i = indiceMinimal(table[table.length - 1]);
    for (let j = etapes.length - 1; j >= 0; j--) {
      coupes[j] = i;
      i = table[j][i].precedent;
    }
  }
  const bornes = [0, ...coupes, Math.max(0, trace.length - 1)];
  return bornes.slice(1).map((fin, i) => trace.slice(bornes[i], fin + 1));
}

/** Recolle des tronçons consécutifs sans doubler le point de jonction. */
export function assemblerTroncons(troncons: readonly (readonly PointGps[])[]): PointGps[] {
  const resultat: PointGps[] = [];
  for (const troncon of troncons) {
    const dernier = resultat.at(-1);
    const jonction = dernier !== undefined && troncon.length > 0 && dernier.lat === troncon[0].lat && dernier.lon === troncon[0].lon;
    resultat.push(...(jonction ? troncon.slice(1) : troncon));
  }
  return resultat;
}

/** Paramètre d'URL « lat,lon,nom|… » : coordonnées à 6 décimales, nom encodé (virgules et barres protégées). */
export function serialiserEtapes(etapes: readonly Etape[]): string {
  return etapes
    .map((e) => [ecrire(e.lat), ecrire(e.lon), encodeURIComponent(e.nom)].join(SEPARATEUR_CHAMPS))
    .join(SEPARATEUR_ETAPES);
}

function decoder(texte: string): string | null {
  try {
    return decodeURIComponent(texte);
  } catch {
    return null;
  }
}

/** Une entrée « lat,lon,nom » : coupée sur ses deux premières virgules seulement. */
function lireEntree(entree: string): Etape | null {
  const premiere = entree.indexOf(SEPARATEUR_CHAMPS);
  const seconde = premiere < 0 ? -1 : entree.indexOf(SEPARATEUR_CHAMPS, premiere + 1);
  if (seconde < 0) return null;
  const point = lirePointParam(entree.slice(0, seconde));
  const nom = decoder(entree.slice(seconde + 1));
  if (!point || nom === null) return null;
  const creee = creerEtape({ ...point, nom });
  return creee.ok ? creee.etape : null;
}

/**
 * Lecture STRICTE du paramètre d'URL : null si une seule entrée est invalide, en double ou en trop (la route
 * répond alors 400 plutôt que de perdre en silence un point de passage). Absent ou vide : aucune étape.
 */
export function lireEtapes(valeur: string | null): Etape[] | null {
  if (valeur === null || valeur === "") return [];
  const entrees = valeur.split(SEPARATEUR_ETAPES, MAX_ETAPES + 1);
  if (entrees.length > MAX_ETAPES) return null;
  const etapes: Etape[] = [];
  for (const entree of entrees) {
    const etape = lireEntree(entree);
    if (!etape || estDoublon(etapes, etape)) return null;
    etapes.push(etape);
  }
  return etapes;
}

/** Stockage en base (colonne TEXT) : tableau JSON de { lat, lon, nom }, sans identifiant (il est recalculé). */
export function serialiserEtapesJson(etapes: readonly Etape[]): string {
  return JSON.stringify(etapes.map((e) => ({ lat: e.lat, lon: e.lon, nom: e.nom })));
}

/**
 * Lecture TOLÉRANTE de la base : JSON illisible ou absent = aucune étape ; entrées invalides et doublons écartés,
 * au plus MAX_ETAPES gardées dans l'ordre.
 */
export function lireEtapesJson(texte: unknown): Etape[] {
  if (typeof texte !== "string" || texte === "") return [];
  let valeur: unknown;
  try {
    valeur = JSON.parse(texte);
  } catch {
    return [];
  }
  if (!Array.isArray(valeur)) return [];
  const etapes: Etape[] = [];
  for (const candidat of valeur) {
    const creee = creerEtape(candidat);
    if (!creee.ok || estDoublon(etapes, creee.etape)) continue;
    etapes.push(creee.etape);
    if (etapes.length === MAX_ETAPES) break;
  }
  return etapes;
}
