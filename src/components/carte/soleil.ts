/**
 * Hauteur du soleil sur l'horizon (formules simplifiées de l'almanach astronomique, précision de l'ordre du degré).
 * Sert seulement à dire « nuit » au lieu d'afficher un UV nul qui n'apprend rien : calcul astronomique, pas une mesure.
 */
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

/** Hauteur du centre du soleil en degrés, à la date et au lieu donnés. */
export function hauteurSoleil(date: Date, lat: number, lon: number): number {
  const d = date.getTime() / 86_400_000 - 10_957.5; // jours depuis J2000,0
  const g = rad(357.529 + 0.98560028 * d);
  const l = rad(280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g));
  const e = rad(23.439 - 0.00000036 * d);
  const declinaison = Math.asin(Math.sin(e) * Math.sin(l));
  const ascension = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l));
  const tempsSideral = rad(280.46061837 + 360.98564736629 * d + lon);
  const angleHoraire = tempsSideral - ascension;
  const phi = rad(lat);
  return deg(Math.asin(Math.sin(phi) * Math.sin(declinaison) + Math.cos(phi) * Math.cos(declinaison) * Math.cos(angleHoraire)));
}

/** Nuit : soleil sous l'horizon (réfraction comprise, −0,833°). */
export function faitNuit(date: Date, lat: number, lon: number): boolean {
  return hauteurSoleil(date, lat, lon) < -0.833;
}
