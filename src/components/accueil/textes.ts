/** Textes de l'accueil, calculés côté serveur (jamais pendant le rendu client : pas d'écart d'hydratation). */
import { formaterDistance, formaterDuree } from "@/app/trajet/format";
import type { ResumeTrajet } from "@/lib/domain/trajet";

/** Fuseau de l'explorateur (désert du Namib) : « aujourd'hui » et « hier » se comptent à son heure, pas à celle du serveur. */
export const FUSEAU = "Africa/Windhoek";

const JOUR_MS = 86_400_000;
const entier = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

/** Jour civil (minuit UTC du même jour calendaire) dans le fuseau donné. */
function jourCivil(date: Date, fuseau: string): number {
  const [a, m, j] = new Intl.DateTimeFormat("en-CA", { timeZone: fuseau, year: "numeric", month: "2-digit", day: "2-digit" })
    .format(date)
    .split("-")
    .map(Number);
  return Date.UTC(a, m - 1, j);
}

/** « aujourd'hui », « hier », « il y a 3 jours » (moins d'une semaine), sinon date courte (« 3 déc. », année si elle diffère). */
export function dateRelative(date: Date, maintenant: Date, fuseau = FUSEAU): string {
  if (Number.isNaN(date.getTime())) return "date inconnue";
  const ecart = Math.round((jourCivil(maintenant, fuseau) - jourCivil(date, fuseau)) / JOUR_MS);
  if (ecart === 0) return "aujourd’hui";
  if (ecart === 1) return "hier";
  if (ecart > 1 && ecart < 7) return `il y a ${ecart} jours`;
  const memeAnnee = new Date(jourCivil(date, fuseau)).getUTCFullYear() === new Date(jourCivil(maintenant, fuseau)).getUTCFullYear();
  return new Intl.DateTimeFormat("fr-FR", { timeZone: fuseau, day: "numeric", month: "short", year: memeAnnee ? undefined : "numeric" }).format(date);
}

/** Espace insécable (U+00A0). */
const INSECABLE = String.fromCodePoint(0xa0);

/** Espaces insécables : « 12,4 km » ou « 4 h 10 » ne se coupent jamais en fin de ligne. */
export const insecable = (texte: string) => texte.replaceAll(" ", INSECABLE);

/** Mètres entiers, séparateur de milliers français, unité insécable : « 1 240 m ». */
export function formaterMetres(m: number): string {
  return `${entier.format(Math.round(m))}${INSECABLE}m`;
}

export function formaterNombrePoints(n: number): string {
  return n > 1 ? `${n} points` : `${n} point`;
}

/** Phrase factuelle du résumé : durée Tobler, distance, montée ; signale les altitudes manquantes. */
export function phraseResume(r: ResumeTrajet, aucuneAltitude: boolean): string {
  const base = `Environ ${insecable(formaterDuree(r.dureeH))} de marche pour ${insecable(formaterDistance(r.distanceM))}`;
  if (aucuneAltitude) return `${base}. Altitudes indisponibles : durée calculée sans la pente.`;
  const montee = r.deniveleMonteeM >= 1 ? `, ${formaterMetres(r.deniveleMonteeM)} de montée.` : ", sans montée.";
  return `${base}${montee}${r.altitudesIncompletes ? " Altitudes en partie indisponibles." : ""}`;
}
