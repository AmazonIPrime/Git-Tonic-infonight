/** Chantier C1 : position, météo réelle et alertes. Fonctions pures, source de vérité. */

export type Position = { lat: number; lon: number };
export type Heure = { heure: string; temperature: number; vent: number; code: number };
/**
 * Mesure du moment. Les champs facultatifs sont absents des relevés enregistrés avant leur ajout, ou null quand la source
 * ne les donne pas : jamais de valeur inventée à la place.
 */
export type Actuel = Heure & {
  humidite: number;
  ressentie?: number | null;
  rafales?: number | null;
  uv?: number | null;
  visibiliteM?: number | null;
};
/** Journée du lieu (heure locale, comme Open-Meteo) : lever, coucher et extrêmes du jour (ceux de l'évaluation du risque de chaleur). */
export type Journee = {
  date: string;
  lever: string | null;
  coucher: string | null;
  temperatureMax: number | null;
  temperatureMin: number | null;
  humiditeMin: number | null;
  humiditeMax: number | null;
  ventMax: number | null;
};
/** `actuelPerime` : la mesure « actuelle » est trop ancienne pour décrire le présent. `journee` : absente des anciens relevés. */
export type Releve = { actuel: Actuel; previsions: Heure[]; actuelPerime?: boolean; journee?: Journee | null };

/** Seuils d'alerte de l'équipe, à ajuster ici seulement. Codes météo OMM : 95 et plus = orage. */
export const SEUILS = { orageCode: 95, chaleurCelsius: 40, ventKmh: 50, autreLieuKm: 10 };

/** Météo reçue pour une position : `recu` est l'heure de réception (UTC) ; hors direct, c'est la dernière donnée réelle enregistrée. */
export type MeteoRecue = { position: Position; recu: string; releve: Releve; enDirect: boolean };

export function lirePosition(lat: unknown, lon: unknown): Position | null {
  if (typeof lat !== "string" || typeof lon !== "string" || !lat.trim() || !lon.trim()) return null;
  const p = { lat: Number(lat), lon: Number(lon) };
  return Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180 ? p : null;
}

/** Distance à vol d'oiseau en kilomètres (formule de haversine, rayon terrestre moyen). */
export function distanceKm(a: Position, b: Position): number {
  const rad = (degres: number) => (degres * Math.PI) / 180;
  const sinus = (degres: number) => Math.sin(rad(degres) / 2) ** 2;
  const h = sinus(b.lat - a.lat) + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * sinus(b.lon - a.lon);
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

function objet(v: unknown): Record<string, unknown> {
  return typeof v === "object" && v !== null ? (v as Record<string, unknown>) : {};
}

function lireHeure(heure: unknown, temperature: unknown, vent: unknown, code: unknown): Heure | null {
  if (typeof heure !== "string" || typeof temperature !== "number") return null;
  if (typeof vent !== "number" || typeof code !== "number") return null;
  return { heure, temperature, vent, code };
}

const nombreOuNull = (v: unknown): number | null => (typeof v === "number" ? v : null);
const texteOuNull = (v: unknown): string | null => (typeof v === "string" ? v : null);

/** Premier jour de la colonne « daily » ; chaque valeur absente reste null. La date est obligatoire. */
function lireJournee(daily: unknown): Journee | null {
  const d = objet(daily);
  const premier = (v: unknown): unknown => (Array.isArray(v) ? v[0] : undefined);
  const date = texteOuNull(premier(d.time));
  if (date === null) return null;
  return {
    date,
    lever: texteOuNull(premier(d.sunrise)),
    coucher: texteOuNull(premier(d.sunset)),
    temperatureMax: nombreOuNull(premier(d.temperature_2m_max)),
    temperatureMin: nombreOuNull(premier(d.temperature_2m_min)),
    humiditeMin: nombreOuNull(premier(d.relative_humidity_2m_min)),
    humiditeMax: nombreOuNull(premier(d.relative_humidity_2m_max)),
    ventMax: nombreOuNull(premier(d.wind_speed_10m_max)),
  };
}

/** Traduit la réponse Open-Meteo ; null si une donnée manque : on n'invente rien. */
export function lireReleve(reponse: unknown): Releve | null {
  const racine = objet(reponse);
  const c = objet(racine.current);
  const h = objet(racine.hourly);
  const actuel = lireHeure(c.time, c.temperature_2m, c.wind_speed_10m, c.weather_code);
  const humidite = c.relative_humidity_2m;
  if (!actuel || typeof humidite !== "number" || !Array.isArray(h.time)) return null;
  const colonne = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
  const temperatures = colonne(h.temperature_2m);
  const vents = colonne(h.wind_speed_10m);
  const codes = colonne(h.weather_code);
  const previsions = h.time.map((t, i) => lireHeure(t, temperatures[i], vents[i], codes[i]));
  if (previsions.includes(null)) return null;
  const mesures = {
    ressentie: nombreOuNull(c.apparent_temperature),
    rafales: nombreOuNull(c.wind_gusts_10m),
    uv: nombreOuNull(c.uv_index),
    visibiliteM: nombreOuNull(c.visibility),
  };
  return { actuel: { ...actuel, humidite, ...mesures }, previsions: previsions as Heure[], journee: lireJournee(racine.daily) };
}

const HEURE_MS = 60 * 60 * 1000;

/**
 * Relevé relu `ecouleMs` après sa réception : les heures terminées sont écartées.
 * Les heures Open-Meteo sont locales et sans fuseau : on ne les compare qu'entre elles.
 */
export function vieillir(releve: Releve, ecouleMs: number): Releve {
  const repere = (heure: string) => Date.parse(`${heure}Z`);
  const maintenant = repere(releve.actuel.heure) + ecouleMs;
  const jourMaintenant = new Date(maintenant).toISOString().slice(0, 10);
  return {
    actuel: releve.actuel,
    actuelPerime: ecouleMs >= HEURE_MS,
    previsions: releve.previsions.filter((p) => repere(p.heure) + HEURE_MS > maintenant),
    // Lever et coucher d'un autre jour ne valent pas pour aujourd'hui : on ne les garde pas.
    journee: releve.journee?.date === jourMaintenant ? releve.journee : null,
  };
}

export type TypeDanger = "orage" | "chaleur" | "vent";
/** `heure` : heure locale Open-Meteo (AAAA-MM-JJTHH:MM) de la première occurrence. */
export type Danger = { type: TypeDanger; heure: string };

const CONDITIONS_DANGER: Record<TypeDanger, (h: Heure) => boolean> = {
  orage: (h) => h.code >= SEUILS.orageCode,
  chaleur: (h) => h.temperature >= SEUILS.chaleurCelsius,
  vent: (h) => h.vent >= SEUILS.ventKmh,
};
const MESSAGES_DANGER: Record<TypeDanger, string> = {
  orage: "Orage annoncé",
  chaleur: `Chaleur de ${SEUILS.chaleurCelsius} °C ou plus`,
  vent: `Vent de ${SEUILS.ventKmh} km/h ou plus`,
};

/** Heures qui comptent : la mesure actuelle (si elle n'est pas périmée) puis les prévisions encore valables. */
function heuresValables(releve: Releve): Heure[] {
  return releve.actuelPerime ? releve.previsions : [releve.actuel, ...releve.previsions];
}

/** Première heure de chaque danger (orage, chaleur, vent), dans cet ordre ; vide si rien n'est annoncé. */
export function dangersMeteo(releve: Releve): Danger[] {
  const heures = heuresValables(releve);
  return (Object.keys(CONDITIONS_DANGER) as TypeDanger[]).flatMap((type) => {
    const trouvee = heures.find(CONDITIONS_DANGER[type]);
    return trouvee ? [{ type, heure: trouvee.heure }] : [];
  });
}

export const heureCourte = (heure: string) => heure.slice(11, 16);

export function alertes(releve: Releve): string[] {
  if (heuresValables(releve).length === 0) return ["Prévision périmée : aucun danger ne peut être exclu."];
  return dangersMeteo(releve).map((d) => `${MESSAGES_DANGER[d.type]} (à partir de ${heureCourte(d.heure)}).`);
}
