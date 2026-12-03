import type { Position } from "@/lib/domain/cockpit";
import { lireMesures, VARIABLES_ACTUELLES, type Grille, type Mesure, type PointMeteo } from "@/lib/domain/meteo-carte";

/** Même source et même variable d'environnement que le cockpit. */
const URL_PAR_DEFAUT = "https://api.open-meteo.com/v1/forecast";
/** Open-Meteo actualise ses valeurs « current » tous les quarts d'heure : 5 min de cache ménagent le quota. */
export const DUREE_CACHE_MS = 5 * 60 * 1000;
export const DELAI_MAX_MS = 8000;
const TAILLE_MAX_CACHE = 2000;

export type GrilleMeteo = {
  pas: number;
  points: PointMeteo[];
  /** Nombre de mailles sans aucune donnée réelle (source muette et rien en cache). */
  manquants: number;
  /** Faux si la source n'a pas répondu : les mailles affichées viennent alors d'anciens relevés réels. */
  enDirect: boolean;
};

export type Dependances = { fetch?: typeof fetch; maintenant?: () => number; url?: string };

type Entree = { mesure: Mesure; recuMs: number };
const cache = new Map<string, Entree>();
const cle = (p: Position) => `${p.lat},${p.lon}`;

/** Pour les tests. */
export function viderCacheMeteo() {
  cache.clear();
}

function memoriser(p: Position, entree: Entree) {
  cache.delete(cle(p));
  cache.set(cle(p), entree);
  // Map garde l'ordre d'insertion : on retire les plus anciennes entrées.
  for (const ancienne of cache.keys()) {
    if (cache.size <= TAILLE_MAX_CACHE) break;
    cache.delete(ancienne);
  }
}

async function interroger(points: readonly Position[], deps: Required<Dependances>): Promise<(Mesure | null)[] | null> {
  const url = new URL(deps.url);
  url.search = new URLSearchParams({
    latitude: points.map((p) => p.lat).join(","),
    longitude: points.map((p) => p.lon).join(","),
    current: VARIABLES_ACTUELLES,
  }).toString();
  try {
    const reponse = await deps.fetch(url, { signal: AbortSignal.timeout(DELAI_MAX_MS) });
    return reponse.ok ? lireMesures(await reponse.json(), points.length) : null;
  } catch {
    return null;
  }
}

/**
 * Météo réelle de chaque maille de la grille. Les mailles relevées il y a moins de 5 min viennent du cache ;
 * les autres sont demandées en une seule requête. Si la source ne répond pas, on garde le dernier relevé réel
 * de la maille (avec son heure), sinon la maille reste vide : jamais de valeur inventée.
 */
export async function obtenirGrilleMeteo(grille: Grille, dependances: Dependances = {}): Promise<GrilleMeteo> {
  const deps: Required<Dependances> = {
    fetch: dependances.fetch ?? fetch,
    maintenant: dependances.maintenant ?? Date.now,
    url: dependances.url || URL_PAR_DEFAUT,
  };
  const maintenant = deps.maintenant();
  const aDemander = grille.points.filter((p) => {
    const e = cache.get(cle(p));
    return !e || maintenant - e.recuMs >= DUREE_CACHE_MS;
  });
  let enDirect = true;
  if (aDemander.length > 0) {
    const mesures = await interroger(aDemander, deps);
    enDirect = mesures !== null;
    aDemander.forEach((p, i) => {
      const mesure = mesures?.[i];
      if (mesure) memoriser(p, { mesure, recuMs: maintenant });
    });
  }
  const points: PointMeteo[] = [];
  for (const p of grille.points) {
    const e = cache.get(cle(p));
    if (e) points.push({ ...p, ...e.mesure, recuLe: new Date(e.recuMs).toISOString() });
  }
  return { pas: grille.pas, points, manquants: grille.points.length - points.length, enDirect };
}
