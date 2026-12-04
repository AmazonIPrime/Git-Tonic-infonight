/**
 * Chantier C2 : pouls mesuré par la caméra du téléphone (photopléthysmographie).
 * Le bout du doigt couvre la caméra et le flash ; le sang absorbe la lumière, la moyenne du rouge
 * de l'image baisse donc à chaque battement. Fonctions pures : aucune valeur n'est jamais inventée,
 * une mesure douteuse renvoie la raison de l'échec.
 */

/** Une image lue : instant (ms) et moyenne de chaque couleur sur l'image (0 à 255). */
export type Echantillon = { t: number; rouge: number; vert: number; bleu: number };

export type RaisonEchec = "duree" | "cadence" | "doigt" | "faible" | "bruit" | "hors_bornes";
export type QualitePouls = "bonne" | "correcte";
export type MesurePouls =
  | { ok: true; bpm: number; qualite: QualitePouls; regularite: number; battements: number }
  | { ok: false; raison: RaisonEchec; message: string };

/** Réglages de la mesure, à ajuster ici seulement. */
export const PARAMETRES_POULS = {
  /** Durée de la mesure lancée par le bouton, et durée minimale acceptée pour calculer. */
  dureeMesureMs: 20_000,
  dureeMinMs: 10_000,
  /** En dessous, la caméra donne trop peu d'images pour suivre un battement. */
  imagesParSecondeMin: 10,
  /** Grille régulière sur laquelle la série est rééchantillonnée. */
  frequenceHz: 30,
  /** Doigt présent : image rouge assez claire, nettement plus rouge que verte ou bleue, sur presque toute la mesure. */
  rougeMin: 60,
  rapportRougeMin: 1.4,
  partDoigtMin: 0.9,
  /** Moyenne glissante retirée pour enlever la dérive lente (pression du doigt, flash qui chauffe). */
  fenetreTendanceMs: 1500,
  /** Lissage du bruit de l'image, plus court qu'un battement à 220 bpm. */
  fenetreLissageMs: 100,
  /** Variation minimale du rouge (écart-type, sur 255) : en dessous, aucun battement lisible. */
  amplitudeMin: 0.1,
  /** Bruit d'image (écart-type retiré par le lissage) au plus égal à cette part du signal lissé. */
  bruitMax: 0.8,
  /** Un pic doit dépasser cette part de l'écart-type du signal. */
  seuilPic: 0.5,
  bpmMin: 35,
  bpmMax: 220,
  intervallesMin: 4,
  /** Intervalle régulier : à moins de 25 % de la médiane. Part d'intervalles réguliers exigée. */
  ecartIntervalle: 0.25,
  regulariteBonne: 0.85,
  regulariteMin: 0.7,
} as const;

const P = PARAMETRES_POULS;

export const MESSAGES_ECHEC: Record<RaisonEchec, string> = {
  duree: "Mesure trop courte : garde le doigt posé jusqu'à la fin du compte à rebours.",
  cadence: "La caméra envoie trop peu d'images : ferme les autres applications puis réessaie.",
  doigt: "Doigt absent : couvre entièrement la caméra et le flash avec le bout du doigt.",
  faible: "Signal trop faible : appuie un peu plus le doigt, sans l'écraser, face à une lumière.",
  bruit: "Trop de bruit : pose le téléphone, garde le doigt bien immobile et réessaie.",
  hors_bornes: `Rythme hors de la plage mesurable (${P.bpmMin} à ${P.bpmMax} bpm) : réessaie ou mesure à la main.`,
};

function echec(raison: RaisonEchec): MesurePouls {
  return { ok: false, raison, message: MESSAGES_ECHEC[raison] };
}

/** Moyenne de chaque couleur des pixels RGBA d'une image (ImageData.data). */
export function moyenneCouleurs(pixels: ArrayLike<number>): { rouge: number; vert: number; bleu: number } {
  const nombre = Math.floor(pixels.length / 4);
  let rouge = 0;
  let vert = 0;
  let bleu = 0;
  for (let i = 0; i < nombre * 4; i += 4) {
    rouge += pixels[i];
    vert += pixels[i + 1];
    bleu += pixels[i + 2];
  }
  return nombre === 0 ? { rouge: 0, vert: 0, bleu: 0 } : { rouge: rouge / nombre, vert: vert / nombre, bleu: bleu / nombre };
}

function moyenne(valeurs: readonly number[]): number {
  return valeurs.reduce((s, v) => s + v, 0) / valeurs.length;
}

function ecartType(valeurs: readonly number[]): number {
  const m = moyenne(valeurs);
  return Math.sqrt(moyenne(valeurs.map((v) => (v - m) ** 2)));
}

export function mediane(valeurs: readonly number[]): number {
  const tri = [...valeurs].sort((a, b) => a - b);
  const milieu = Math.floor(tri.length / 2);
  return tri.length % 2 === 1 ? tri[milieu] : (tri[milieu - 1] + tri[milieu]) / 2;
}

function doigtPresent(e: Echantillon): boolean {
  return e.rouge >= P.rougeMin && e.rouge >= P.rapportRougeMin * Math.max(e.vert, e.bleu);
}

/** Rouge rééchantillonné à pas fixe (interpolation linéaire), inversé : un battement devient un pic. */
function grilleReguliere(serie: readonly Echantillon[], pasMs: number): number[] {
  const valeurs: number[] = [];
  let j = 0;
  for (let t = serie[0].t; t <= serie.at(-1)!.t; t += pasMs) {
    while (serie[j + 1].t < t) j++;
    const a = serie[j];
    const b = serie[j + 1];
    const part = b.t === a.t ? 0 : (t - a.t) / (b.t - a.t);
    valeurs.push(-(a.rouge + (b.rouge - a.rouge) * part));
  }
  return valeurs;
}

/** Moyenne glissante centrée sur `largeur` points (tronquée aux bords). */
export function moyenneGlissante(valeurs: readonly number[], largeur: number): number[] {
  const demi = Math.floor(largeur / 2);
  const cumul = [0];
  for (const v of valeurs) cumul.push(cumul.at(-1)! + v);
  return valeurs.map((_, i) => {
    const debut = Math.max(0, i - demi);
    const fin = Math.min(valeurs.length, i + demi + 1);
    return (cumul[fin] - cumul[debut]) / (fin - debut);
  });
}

/**
 * Indices des pics : maximum local au-dessus du seuil, au moins `refractaire` points après le pic retenu
 * précédent. Deux pics trop proches : le plus haut l'emporte.
 */
export function detecterPics(signal: readonly number[], seuil: number, refractaire: number): number[] {
  const pics: number[] = [];
  for (let i = 1; i < signal.length - 1; i++) {
    if (signal[i] <= seuil || signal[i] <= signal[i - 1] || signal[i] < signal[i + 1]) continue;
    const dernier = pics.at(-1);
    if (dernier === undefined || i - dernier >= refractaire) pics.push(i);
    else if (signal[i] > signal[dernier]) pics[pics.length - 1] = i;
  }
  return pics;
}

/** Contrôles avant calcul : durée, cadence des images, présence du doigt. */
function controlerSerie(serie: readonly Echantillon[]): RaisonEchec | null {
  if (serie.length < 2) return "duree";
  const duree = serie.at(-1)!.t - serie[0].t;
  if (duree < P.dureeMinMs) return "duree";
  if (serie.length / (duree / 1000) < P.imagesParSecondeMin) return "cadence";
  const avecDoigt = serie.filter(doigtPresent).length;
  return avecDoigt / serie.length < P.partDoigtMin ? "doigt" : null;
}

/**
 * Fréquence cardiaque à partir de la série des images (15 à 20 s conseillées) :
 * retrait de la tendance, lissage, pics avec période réfractaire, médiane des intervalles.
 * Résultat accepté seulement entre 35 et 220 bpm avec des battements réguliers ; sinon la raison de l'échec.
 */
export function mesurerPouls(echantillons: readonly Echantillon[]): MesurePouls {
  const serie = echantillons.filter((e) => Number.isFinite(e.t) && Number.isFinite(e.rouge)).toSorted((a, b) => a.t - b.t);
  const probleme = controlerSerie(serie);
  if (probleme) return echec(probleme);

  const pasMs = 1000 / P.frequenceHz;
  const brut = grilleReguliere(serie, pasMs);
  const tendance = moyenneGlissante(brut, Math.round(P.fenetreTendanceMs / pasMs));
  const sansTendance = brut.map((v, i) => v - tendance[i]);
  const lisse = moyenneGlissante(sansTendance, Math.round(P.fenetreLissageMs / pasMs));
  const amplitude = ecartType(lisse);
  if (amplitude < P.amplitudeMin) return echec("faible");
  if (ecartType(sansTendance.map((v, i) => v - lisse[i])) > P.bruitMax * amplitude) return echec("bruit");

  const refractaire = Math.floor(60_000 / P.bpmMax / pasMs);
  const pics = detecterPics(lisse, P.seuilPic * amplitude, refractaire);
  const intervalles = pics.slice(1).map((p, i) => (p - pics[i]) * pasMs);
  if (intervalles.length < P.intervallesMin) return echec("bruit");

  const intervalle = mediane(intervalles);
  const regularite = intervalles.filter((d) => Math.abs(d - intervalle) <= P.ecartIntervalle * intervalle).length / intervalles.length;
  if (regularite < P.regulariteMin) return echec("bruit");
  const bpm = Math.round(60_000 / intervalle);
  if (bpm < P.bpmMin || bpm > P.bpmMax) return echec("hors_bornes");
  const qualite: QualitePouls = regularite >= P.regulariteBonne ? "bonne" : "correcte";
  return { ok: true, bpm, qualite, regularite, battements: pics.length };
}

/** « 72 bpm, mesure de bonne qualité », ou la raison de l'échec. */
export function resumeMesure(mesure: MesurePouls): string {
  return mesure.ok ? `${mesure.bpm} bpm, mesure de ${mesure.qualite} qualité` : mesure.message;
}
