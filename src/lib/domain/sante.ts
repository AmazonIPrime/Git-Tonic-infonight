/**
 * Chantier C2 : risque de coup de chaleur. Fonctions pures, source de vérité.
 * La règle est exposée (REGLE + liste des facteurs) pour que le défi Data Detective puisse l'expliquer.
 */

export const SYMPTOMES = ["maux_de_tete", "nausee", "crampes", "confusion"] as const;
export type Symptome = (typeof SYMPTOMES)[number];
export const LIBELLES_SYMPTOMES: Record<Symptome, string> = {
  maux_de_tete: "maux de tête",
  nausee: "nausée",
  crampes: "crampes",
  confusion: "confusion",
};

export type Jour = {
  date: string;
  temperatureMax: number;
  temperatureMin: number;
  humiditeMin: number;
  humiditeMax: number;
  ventMax: number;
};
/** Jours passés et prévus à la position, avec le décalage horaire local renvoyé par Open-Meteo. */
export type Conditions = { decalageSecondes: number; jours: Jour[] };
export type Constantes = { frequenceCardiaque: number; eauLitres: number; symptomes: Symptome[] };
export type ConstantesDatees = Constantes & { id: number; saisie: string };

export const NIVEAUX = ["faible", "modéré", "élevé", "critique"] as const;
export type Niveau = (typeof NIVEAUX)[number];
export type Facteur = { nom: string; valeur: string; points: number; explication: string };
export type Risque = {
  niveau: Niveau;
  points: number;
  reporter: boolean;
  recommandation: string;
  facteurs: Facteur[];
  manquantes: string[];
};

/** Règle de calcul de l'équipe, à ajuster ici seulement. Chaque palier atteint ajoute 1 point. */
export const REGLE = {
  /** Catégories de l'indice de chaleur NOAA en °C : prudence, prudence extrême, danger, danger extrême. */
  paliersIndiceChaleur: [27, 32, 41, 54],
  /** Besoin en eau sur 24 h (litres) selon le nombre de paliers de chaleur atteints (0 à 4). */
  besoinEauLitres: [2.5, 3.5, 5, 6, 7],
  /** Fréquence cardiaque au repos (bpm). */
  paliersFrequenceCardiaque: [100, 120],
  /** Part du besoin en eau réellement bue : 1 point sous 80 %, 2 points sous 50 %. */
  paliersHydratation: [0.8, 0.5],
  /** Points à partir desquels le niveau devient modéré, élevé, critique. La confusion donne « critique » d'office. */
  seuilsNiveau: [2, 4, 6],
  validiteConstantesHeures: 12,
};

export const BORNES = {
  frequenceCardiaque: { min: 30, max: 220 },
  eauLitres: { min: 0, max: 20 },
};

const RECOMMANDATIONS: Record<Niveau, string> = {
  faible: "Départ possible : bois régulièrement et surveille tes sensations.",
  modéré: "Départ possible avec précautions : pars aux heures fraîches, emporte plus d'eau, fais des pauses à l'ombre.",
  élevé: "Reporter le départ : la chaleur et ton état rendent la sortie dangereuse.",
  critique: "Reporter le départ. Signes graves : mets-toi à l'ombre, refroidis-toi, bois et alerte le QG.",
};

const CHAMPS_JOUR = {
  temperatureMax: "temperature_2m_max",
  temperatureMin: "temperature_2m_min",
  humiditeMin: "relative_humidity_2m_min",
  humiditeMax: "relative_humidity_2m_max",
  ventMax: "wind_speed_10m_max",
} as const;
/** Variables « daily » à demander à Open-Meteo. */
export const VARIABLES_JOUR = Object.values(CHAMPS_JOUR).join(",");

/** Nombre de seuils (croissants) atteints par la valeur. */
export function paliers(valeur: number, seuils: readonly number[]): number {
  return seuils.filter((s) => valeur >= s).length;
}

const arrondi = (n: number) => Math.round(n * 10) / 10;

/**
 * Indice de chaleur NOAA (régression de Rothfusz), calculé à partir de 27 °C.
 * Jamais inférieur à la température de l'air : en air sec la régression la sous-estimerait.
 */
export function indiceChaleur(temperature: number, humidite: number): number {
  if (temperature < 27) return temperature;
  const t = (temperature * 9) / 5 + 32;
  const h = humidite;
  const f =
    -42.379 + 2.04901523 * t + 10.14333127 * h - 0.22475541 * t * h - 0.00683783 * t * t -
    0.05481717 * h * h + 0.00122874 * t * t * h + 0.00085282 * t * h * h - 0.00000199 * t * t * h * h;
  return Math.max(temperature, ((f - 32) * 5) / 9);
}

function objet(v: unknown): Record<string, unknown> {
  return typeof v === "object" && v !== null ? (v as Record<string, unknown>) : {};
}

function lireJour(date: unknown, colonnes: Record<string, unknown>, rang: number): Jour | null {
  if (typeof date !== "string") return null;
  const jour: Record<string, unknown> = { date };
  for (const [cle, champ] of Object.entries(CHAMPS_JOUR)) {
    const colonne = colonnes[champ];
    const valeur: unknown = Array.isArray(colonne) ? colonne[rang] : undefined;
    if (typeof valeur !== "number") return null;
    jour[cle] = valeur;
  }
  return jour as Jour;
}

/** Traduit la réponse Open-Meteo ; null si une donnée manque : on n'invente rien. */
export function lireConditions(reponse: unknown): Conditions | null {
  const racine = objet(reponse);
  const colonnes = objet(racine.daily);
  const decalage = racine.utc_offset_seconds;
  if (typeof decalage !== "number" || !Array.isArray(colonnes.time) || colonnes.time.length === 0) return null;
  const jours = colonnes.time.map((date, rang) => lireJour(date, colonnes, rang));
  if (jours.includes(null)) return null;
  return { decalageSecondes: decalage, jours: jours as Jour[] };
}

/** Le jour du départ (aujourd'hui, heure locale de la position) ; null s'il n'est pas dans les données. */
export function jourDuDepart(conditions: Conditions, maintenant: Date): Jour | null {
  const date = new Date(maintenant.getTime() + conditions.decalageSecondes * 1000).toISOString().slice(0, 10);
  return conditions.jours.find((j) => j.date === date) ?? null;
}

/** Les dernières constantes, si elles sont assez récentes pour juger de l'état actuel. */
export function constantesValides(derniere: ConstantesDatees | undefined, maintenant: Date): ConstantesDatees | null {
  if (!derniere) return null;
  const heures = (maintenant.getTime() - Date.parse(derniere.saisie)) / 3_600_000;
  return heures >= 0 && heures <= REGLE.validiteConstantesHeures ? derniere : null;
}

function nombreBorne(v: unknown, { min, max }: { min: number; max: number }): number | null {
  if (typeof v !== "string" || v.trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
}

/** Valide une saisie de formulaire ; null si une valeur est absente, hors bornes ou inconnue. */
export function validerConstantes(saisie: {
  frequenceCardiaque: unknown;
  eauLitres: unknown;
  symptomes: readonly unknown[];
}): Constantes | null {
  const frequenceCardiaque = nombreBorne(saisie.frequenceCardiaque, BORNES.frequenceCardiaque);
  const eauLitres = nombreBorne(saisie.eauLitres, BORNES.eauLitres);
  const symptomes = SYMPTOMES.filter((s) => saisie.symptomes.includes(s));
  if (frequenceCardiaque === null || !Number.isInteger(frequenceCardiaque) || eauLitres === null) return null;
  if (symptomes.length !== new Set(saisie.symptomes).size) return null;
  return { frequenceCardiaque, eauLitres, symptomes };
}

function facteurChaleur(jour: Jour): Facteur {
  const indice = indiceChaleur(jour.temperatureMax, jour.humiditeMin);
  return {
    nom: "Indice de chaleur du jour",
    valeur: `${arrondi(indice)} °C`,
    points: paliers(indice, REGLE.paliersIndiceChaleur),
    explication: `Max ${jour.temperatureMax} °C avec ${jour.humiditeMin} % d'humidité (NOAA). 1 point par palier atteint : ${REGLE.paliersIndiceChaleur.join(", ")} °C.`,
  };
}

function facteurPouls(frequenceCardiaque: number): Facteur {
  return {
    nom: "Fréquence cardiaque",
    valeur: `${frequenceCardiaque} bpm`,
    points: paliers(frequenceCardiaque, REGLE.paliersFrequenceCardiaque),
    explication: `1 point par palier atteint : ${REGLE.paliersFrequenceCardiaque.join(", ")} bpm.`,
  };
}

function facteurEau(eauLitres: number, besoin: number): Facteur {
  const part = eauLitres / besoin;
  return {
    nom: "Hydratation sur 24 h",
    valeur: `${eauLitres} L pour ${besoin} L nécessaires (${Math.round(part * 100)} %)`,
    points: REGLE.paliersHydratation.filter((s) => part < s).length,
    explication: "1 point sous 80 % du besoin, 2 points sous 50 %. Le besoin dépend de la chaleur du jour.",
  };
}

function facteurSymptomes(symptomes: readonly Symptome[]): Facteur {
  return {
    nom: "Symptômes",
    valeur: symptomes.length === 0 ? "aucun" : symptomes.map((s) => LIBELLES_SYMPTOMES[s]).join(", "),
    points: symptomes.length,
    explication: "1 point par symptôme. La confusion donne le niveau critique d'office.",
  };
}

/** Risque de coup de chaleur pour le jour du départ ; les données absentes sont listées, jamais remplacées. */
export function evaluerRisque(jour: Jour | null, constantes: Constantes | null): Risque {
  const facteurs: Facteur[] = [];
  const manquantes: string[] = [];
  if (jour) facteurs.push(facteurChaleur(jour));
  else manquantes.push("Météo du jour à ta position : besoin en eau minimal retenu.");
  if (constantes) {
    const besoin = REGLE.besoinEauLitres[facteurs[0]?.points ?? 0];
    facteurs.push(facteurPouls(constantes.frequenceCardiaque), facteurEau(constantes.eauLitres, besoin), facteurSymptomes(constantes.symptomes));
  } else {
    manquantes.push(`Constantes de moins de ${REGLE.validiteConstantesHeures} h : saisis-les ci-dessous.`);
  }
  const points = facteurs.reduce((total, f) => total + f.points, 0);
  const niveau = constantes?.symptomes.includes("confusion") ? "critique" : NIVEAUX[paliers(points, REGLE.seuilsNiveau)];
  return {
    niveau,
    points,
    reporter: niveau === "élevé" || niveau === "critique",
    recommandation: RECOMMANDATIONS[niveau],
    facteurs,
    manquantes,
  };
}
