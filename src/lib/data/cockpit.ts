import { getDb } from "@/lib/db/connexion";
import { VARIABLES_JOUR } from "@/lib/domain/sante";
import { lireReleve, vieillir, type MeteoRecue, type Position, type Releve } from "@/lib/domain/cockpit";

export type Meteo = MeteoRecue;

const URL_PAR_DEFAUT = "https://api.open-meteo.com/v1/forecast";
/** En deçà, le relevé enregistré pour la même position est réutilisé sans rappeler la source. */
const FRAICHEUR_MS = 10 * 60 * 1000;

async function interroger({ lat, lon }: Position): Promise<Releve | null> {
  const url = new URL(process.env.METEO_URL ?? URL_PAR_DEFAUT);
  const champs = "temperature_2m,wind_speed_10m,weather_code";
  url.search = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    current: `${champs},relative_humidity_2m,apparent_temperature,wind_gusts_10m,uv_index,visibility`,
    hourly: champs,
    forecast_hours: "12",
    daily: `sunrise,sunset,${VARIABLES_JOUR}`,
    forecast_days: "1",
    timezone: "auto",
  }).toString();
  try {
    const reponse = await fetch(url, { signal: AbortSignal.timeout(8000) });
    return reponse.ok ? lireReleve(await reponse.json()) : null;
  } catch {
    return null;
  }
}

function dernierEnregistre(): Meteo | null {
  const l = getDb().prepare("SELECT * FROM dernier_releve WHERE id = 1").get();
  if (!l) return null;
  return {
    position: { lat: Number(l.lat), lon: Number(l.lon) },
    recu: l.recu as string,
    releve: JSON.parse(l.releve as string) as Releve,
    enDirect: false,
  };
}

function estRecent(meteo: Meteo, { lat, lon }: Position): boolean {
  const memeLieu = meteo.position.lat === lat && meteo.position.lon === lon;
  return memeLieu && Date.now() - Date.parse(meteo.recu) < FRAICHEUR_MS;
}

function ancien(meteo: Meteo): Meteo {
  return { ...meteo, releve: vieillir(meteo.releve, Date.now() - Date.parse(meteo.recu)) };
}

/** Météo récente ou en direct, sinon la dernière donnée réelle reçue avec son heure et sa position. */
export async function obtenirMeteo(position: Position): Promise<Meteo | null> {
  const enregistre = dernierEnregistre();
  if (enregistre && estRecent(enregistre, position)) return { ...enregistre, enDirect: true };
  const releve = await interroger(position);
  if (!releve) return enregistre && ancien(enregistre);
  const recu = new Date().toISOString();
  getDb()
    .prepare("INSERT OR REPLACE INTO dernier_releve (id, lat, lon, recu, releve) VALUES (1, ?, ?, ?, ?)")
    .run(position.lat, position.lon, recu, JSON.stringify(releve));
  return { position, recu, releve, enDirect: true };
}
