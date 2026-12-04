import { getDb } from "@/lib/db/connexion";
import type { Position } from "@/lib/domain/cockpit";
import {
  lireConditions,
  lireSourcePouls,
  SYMPTOMES,
  VARIABLES_JOUR,
  type Conditions,
  type Constantes,
  type ConstantesDatees,
  type ReleveSante,
} from "@/lib/domain/sante";

/** Dernières saisies, la plus récente d'abord. */
export function listerConstantes(limite = 10): ConstantesDatees[] {
  const lignes = getDb()
    .prepare(
      "SELECT c.*, s.source FROM constantes c LEFT JOIN sources_pouls s ON s.constante_id = c.id ORDER BY c.saisie DESC, c.id DESC LIMIT ?",
    )
    .all(limite);
  return lignes.map((l) => ({
    id: Number(l.id),
    saisie: l.saisie as string,
    frequenceCardiaque: Number(l.frequence_cardiaque),
    eauLitres: Number(l.eau_litres),
    symptomes: SYMPTOMES.filter((s) => String(l.symptomes).split(",").includes(s)),
    sourcePouls: lireSourcePouls(l.source) ?? "saisie",
  }));
}

/** Enregistre la saisie et la source du pouls dans la même transaction. */
export function enregistrerConstantes(c: Constantes, saisie: string): void {
  const db = getDb();
  db.exec("BEGIN");
  try {
    const { lastInsertRowid } = db
      .prepare("INSERT INTO constantes (saisie, frequence_cardiaque, eau_litres, symptomes) VALUES (?, ?, ?, ?)")
      .run(saisie, c.frequenceCardiaque, c.eauLitres, c.symptomes.join(","));
    db.prepare("INSERT INTO sources_pouls (constante_id, source) VALUES (?, ?)").run(lastInsertRowid, c.sourcePouls ?? "saisie");
    db.exec("COMMIT");
  } catch (erreur) {
    db.exec("ROLLBACK");
    throw erreur;
  }
}

/** positionDemandee : celle de la page ou, à défaut, celle du cockpit ; elle peut différer du relevé hors ligne. */
export type ConditionsRecues = ReleveSante & { conditions: Conditions };

const URL_PAR_DEFAUT = "https://api.open-meteo.com/v1/forecast";

async function interroger({ lat, lon }: Position): Promise<Conditions | null> {
  const url = new URL(process.env.METEO_URL ?? URL_PAR_DEFAUT);
  url.search = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    daily: VARIABLES_JOUR,
    past_days: "3",
    forecast_days: "3",
    timezone: "auto",
  }).toString();
  try {
    const reponse = await fetch(url, { signal: AbortSignal.timeout(8000) });
    return reponse.ok ? lireConditions(await reponse.json()) : null;
  } catch {
    return null;
  }
}

/** Dernière position où le cockpit a reçu la météo (table du chantier C1, lue sans la modifier). */
function positionDuCockpit(): Position | null {
  const l = getDb().prepare("SELECT lat, lon FROM dernier_releve WHERE id = 1").get();
  return l ? { lat: Number(l.lat), lon: Number(l.lon) } : null;
}

function conditionsEnregistrees(positionDemandee: Position | null): ConditionsRecues | null {
  const l = getDb().prepare("SELECT * FROM conditions_sante WHERE id = 1").get();
  if (!l) return null;
  const conditions = JSON.parse(l.conditions as string) as Conditions;
  const position = { lat: Number(l.lat), lon: Number(l.lon) };
  return { position, positionDemandee, recu: l.recu as string, conditions, enDirect: false };
}

/**
 * Conditions des 3 derniers jours et des 3 prochains à la position donnée, sinon à la dernière position du cockpit.
 * Source injoignable : le dernier relevé réel enregistré, avec son heure de réception.
 */
export async function obtenirConditions(position: Position | null): Promise<ConditionsRecues | null> {
  const ici = position ?? positionDuCockpit();
  const conditions = ici ? await interroger(ici) : null;
  if (!ici || !conditions) return conditionsEnregistrees(ici);
  const recu = new Date().toISOString();
  getDb()
    .prepare("INSERT OR REPLACE INTO conditions_sante (id, lat, lon, recu, conditions) VALUES (1, ?, ?, ?, ?)")
    .run(ici.lat, ici.lon, recu, JSON.stringify(conditions));
  return { position: ici, positionDemandee: ici, recu, conditions, enDirect: true };
}
