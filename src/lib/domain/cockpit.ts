/** Chantier C1 : position, météo réelle et alertes. Fonctions pures, source de vérité. */

export type Position = { lat: number; lon: number };
export type Heure = { heure: string; temperature: number; vent: number; code: number };
/** `actuelPerime` : la mesure « actuelle » est trop ancienne pour décrire le présent. */
export type Releve = { actuel: Heure & { humidite: number }; previsions: Heure[]; actuelPerime?: boolean };

/** Seuils d'alerte de l'équipe, à ajuster ici seulement. Codes météo OMM : 95 et plus = orage. */
export const SEUILS = { orageCode: 95, chaleurCelsius: 40, ventKmh: 50, autreLieuKm: 10 };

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
  return { actuel: { ...actuel, humidite }, previsions: previsions as Heure[] };
}

function premiere(heures: readonly Heure[], condition: (h: Heure) => boolean, message: string): string[] {
  const trouvee = heures.find(condition);
  return trouvee ? [`${message} (à partir de ${trouvee.heure.slice(11, 16)}).`] : [];
}

const HEURE_MS = 60 * 60 * 1000;

/**
 * Relevé relu `ecouleMs` après sa réception : les heures terminées sont écartées.
 * Les heures Open-Meteo sont locales et sans fuseau : on ne les compare qu'entre elles.
 */
export function vieillir(releve: Releve, ecouleMs: number): Releve {
  const repere = (heure: string) => Date.parse(`${heure}Z`);
  const maintenant = repere(releve.actuel.heure) + ecouleMs;
  return {
    actuel: releve.actuel,
    actuelPerime: ecouleMs >= HEURE_MS,
    previsions: releve.previsions.filter((p) => repere(p.heure) + HEURE_MS > maintenant),
  };
}

export function alertes(releve: Releve): string[] {
  const heures = releve.actuelPerime ? releve.previsions : [releve.actuel, ...releve.previsions];
  if (heures.length === 0) return ["Prévision périmée : aucun danger ne peut être exclu."];
  return [
    ...premiere(heures, (h) => h.code >= SEUILS.orageCode, "Orage annoncé"),
    ...premiere(heures, (h) => h.temperature >= SEUILS.chaleurCelsius, `Chaleur de ${SEUILS.chaleurCelsius} °C ou plus`),
    ...premiere(heures, (h) => h.vent >= SEUILS.ventKmh, `Vent de ${SEUILS.ventKmh} km/h ou plus`),
  ];
}
