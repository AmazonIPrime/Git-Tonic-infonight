import { getDb } from "@/lib/db/connexion";
import {
  boiteTuile,
  cleTuile,
  dedoublonner,
  lieuxDansCouloir,
  lireLieuxJson,
  lireReponseOverpass,
  rangerParTuile,
  requeteOverpass,
  routeValide,
  tuilesCouloir,
  type LieuCouloir,
  type LieuOsm,
  type Tuile,
} from "@/lib/domain/lieux-osm";
import type { PointGps } from "@/lib/domain/trajet";

/** Serveur Overpass principal (souvent saturé : « 502 at capacity »). */
export const URL_OVERPASS_DEFAUT = "https://overpass-api.de/api/interpreter";
/** Serveur de secours, interrogé quand le principal échoue (données OSM parfois plus anciennes de quelques mois). */
export const URL_OVERPASS_SECOURS_DEFAUT = "https://overpass.kumi.systems/api/interpreter";
export const DELAI_OVERPASS_MS = 25_000;
/** Une tuile lue il y a moins de 7 jours n'est pas redemandée. */
export const VALIDITE_CACHE_MS = 7 * 24 * 3600 * 1000;
/**
 * Tuiles demandées au plus par appel (une seule requête Overpass pour toutes) : 16 tuiles couvrent environ 400 km de
 * route. Au-delà, les tuiles suivantes sont signalées non chargées ; un nouvel appel les charge, le cache gardant les
 * premières.
 */
export const MAX_TUILES_PAR_APPEL = 16;

/** Identité générique envoyée aux services publics (aucune donnée personnelle). */
const ENTETES = {
  "User-Agent": "assistant-explorateur/0.1",
  Accept: "application/json",
  "Content-Type": "application/x-www-form-urlencoded",
};

export type ResultatLieuxCouloir = {
  /** Lieux à moins de la marge de la route, classés du départ vers l'arrivée. */
  lieux: LieuCouloir[];
  /** Tuiles qui couvrent le couloir. */
  tuiles: number;
  /** Tuiles sans aucune donnée : au-delà de MAX_TUILES_PAR_APPEL, ou serveurs Overpass injoignables. */
  tuilesNonChargees: number;
  /** Tuiles servies depuis un cache de plus de 7 jours, faute de réponse d'Overpass. */
  tuilesPerimees: number;
  /** true : tout le couloir est couvert par des données fraîches. */
  complet: boolean;
  /** Explication en français quand le résultat n'est pas complet, null sinon. */
  message: string | null;
  source: string;
};

const SOURCE = "Lieux © contributeurs OpenStreetMap (Overpass API)";

/** Réponse d'un serveur Overpass, null en cas d'échec (réseau, délai, statut, texte illisible, réponse partielle). */
async function interrogerServeur(url: string, requete: string, appel: typeof fetch): Promise<LieuOsm[] | null> {
  try {
    const reponse = await appel(url, {
      method: "POST",
      headers: ENTETES,
      body: new URLSearchParams({ data: requete }).toString(),
      signal: AbortSignal.timeout(DELAI_OVERPASS_MS),
    });
    if (!reponse.ok) return null;
    const lieux = lireReponseOverpass(JSON.parse(await reponse.text()));
    if (!lieux) console.error(`Overpass ${url} : réponse incomplète`);
    return lieux;
  } catch (erreur) {
    console.error(`Overpass ${url} indisponible`, erreur);
    return null;
  }
}

/**
 * Respect du service public Overpass : une requête à la fois (file), jamais deux fois la même en même temps, au plus
 * MAX_REQUETES_EN_ATTENTE en file (au-delà : refus immédiat), et plus aucune requête pendant PAUSE_APRES_ECHEC_MS
 * après un échec des deux serveurs, pour ne pas marteler un serveur saturé.
 */
export const MAX_REQUETES_EN_ATTENTE = 3;
export const PAUSE_APRES_ECHEC_MS = 60_000;

const etatOverpass = { pauseJusquaMs: 0, file: Promise.resolve() as Promise<unknown>, enCours: new Map<string, Promise<LieuOsm[] | null>>() };

/** Remet à zéro la file, les requêtes en cours et la pause (pour les tests). */
export function reinitialiserOverpass(): void {
  etatOverpass.pauseJusquaMs = 0;
  etatOverpass.file = Promise.resolve();
  etatOverpass.enCours.clear();
}

/** Lieux de ces tuiles : serveur principal, puis serveur de secours s'il échoue ; null si les deux échouent. */
export function interrogerOverpass(tuiles: readonly Tuile[], appel: typeof fetch = fetch, maintenant: Date = new Date()): Promise<LieuOsm[] | null> {
  const requete = requeteOverpass(tuiles.map(boiteTuile));
  if (maintenant.getTime() < etatOverpass.pauseJusquaMs) return Promise.resolve(null);
  const enCours = etatOverpass.enCours.get(requete);
  if (enCours) return enCours;
  if (etatOverpass.enCours.size >= MAX_REQUETES_EN_ATTENTE) return Promise.resolve(null);
  const principal = process.env.OVERPASS_URL || URL_OVERPASS_DEFAUT;
  const secours = process.env.OVERPASS_SECOURS_URL || URL_OVERPASS_SECOURS_DEFAUT;
  const suite = etatOverpass.file
    .then(async () => (await interrogerServeur(principal, requete, appel)) ?? interrogerServeur(secours, requete, appel))
    .then((lieux) => {
      if (lieux === null) etatOverpass.pauseJusquaMs = maintenant.getTime() + PAUSE_APRES_ECHEC_MS;
      return lieux;
    })
    .finally(() => etatOverpass.enCours.delete(requete));
  etatOverpass.enCours.set(requete, suite);
  etatOverpass.file = suite;
  return suite;
}

type TuileEnCache = { luLe: number; lieux: LieuOsm[] };

function lireCache(cles: readonly string[]): Map<string, TuileEnCache> {
  const lignes = getDb()
    .prepare("SELECT cle, lu_le, lieux FROM lieux_osm_tuiles WHERE cle IN (SELECT value FROM json_each(?))")
    .all(JSON.stringify(cles));
  return new Map(lignes.map((l) => [String(l.cle), { luLe: Date.parse(String(l.lu_le)), lieux: lireLieuxJson(l.lieux) }]));
}

function ecrireCache(parTuile: ReadonlyMap<string, readonly LieuOsm[]>, maintenant: Date): void {
  const db = getDb();
  const ecriture = db.prepare("INSERT OR REPLACE INTO lieux_osm_tuiles (cle, lu_le, lieux) VALUES (?, ?, ?)");
  db.exec("BEGIN");
  try {
    for (const [cle, lieux] of parTuile) ecriture.run(cle, maintenant.toISOString(), JSON.stringify(lieux));
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

function expliquer(r: Pick<ResultatLieuxCouloir, "tuiles" | "tuilesNonChargees" | "tuilesPerimees">, depassement: boolean): string | null {
  const parties: string[] = [];
  if (r.tuilesNonChargees > 0) {
    const cause = depassement ? "trajet trop long pour un seul appel, relancer pour la suite" : "serveurs OpenStreetMap injoignables";
    parties.push(`${r.tuilesNonChargees} zone(s) sur ${r.tuiles} sans données (${cause})`);
  }
  if (r.tuilesPerimees > 0) parties.push(`${r.tuilesPerimees} zone(s) sur ${r.tuiles} lues il y a plus de 7 jours`);
  return parties.length > 0 ? `Lieux incomplets : ${parties.join(" ; ")}.` : null;
}

/**
 * Lieux réels d'OpenStreetMap (camps, refuges, abris, eau, stations-service, villes et villages) à moins de margeM
 * de la route. Le couloir est couvert par des tuiles fixes de 0,25° gardées en base 7 jours : seules les tuiles
 * absentes ou périmées sont demandées, en une seule requête Overpass, au plus MAX_TUILES_PAR_APPEL à la fois (dans
 * l'ordre du trajet). Une réponse en échec n'est jamais mise en cache ; à défaut, le cache périmé sert encore.
 * Ne lève pas d'erreur réseau : le résultat dit ce qui manque.
 */
export async function rechercherLieuxCouloir(
  route: readonly PointGps[],
  margeM = 3000,
  appel: typeof fetch = fetch,
  maintenant: Date = new Date(),
): Promise<ResultatLieuxCouloir> {
  const points = routeValide(route);
  const tuiles = tuilesCouloir(points, margeM);
  const cache = lireCache(tuiles.map(cleTuile));
  const fraiche = (t: Tuile) => (cache.get(cleTuile(t))?.luLe ?? -Infinity) > maintenant.getTime() - VALIDITE_CACHE_MS;
  const aCharger = tuiles.filter((t) => !fraiche(t));
  const demandees = aCharger.slice(0, MAX_TUILES_PAR_APPEL);
  const recues = demandees.length > 0 ? await interrogerOverpass(demandees, appel, maintenant) : null;
  const nouvelles = recues ? rangerParTuile(recues, demandees) : new Map<string, LieuOsm[]>();
  if (nouvelles.size > 0) ecrireCache(nouvelles, maintenant);

  let tuilesNonChargees = 0;
  let tuilesPerimees = 0;
  const lieux = tuiles.flatMap((t) => {
    const cle = cleTuile(t);
    const lus = nouvelles.get(cle) ?? cache.get(cle)?.lieux;
    if (!lus) tuilesNonChargees++;
    else if (!nouvelles.has(cle) && !fraiche(t)) tuilesPerimees++;
    return lus ?? [];
  });
  const compte = { tuiles: tuiles.length, tuilesNonChargees, tuilesPerimees };
  const message = expliquer(compte, aCharger.length > MAX_TUILES_PAR_APPEL && recues !== null);
  return {
    lieux: lieuxDansCouloir(points, dedoublonner(lieux), margeM),
    ...compte,
    complet: message === null,
    message,
    source: SOURCE,
  };
}
