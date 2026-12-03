/** Passage des trajets enregistrés (base) à ce qu'affiche l'accueil. Pur : la date courante est un paramètre. */
import { formaterDistance, formaterDuree } from "@/app/trajet/format";
import type { Trajet } from "@/lib/data/trajet";
import { resumerTrajet, type PointGps } from "@/lib/domain/trajet";
import { dateRelative, formaterMetres, formaterNombrePoints, phraseResume } from "./textes";

/** Valeur absente (aucune altitude connue) : jamais de zéro inventé. */
export const INCONNU = "—";

export type StatTrajet = { libelle: string; valeur: string };
export type VueTrajet = {
  id: number;
  nom: string;
  /** « hier · 14 points ». */
  sousTitre: string;
  stats: StatTrajet[];
  resume: string;
  points: PointGps[];
};
export type StatsGlobales = { trajets: number; distanceM: number; monteeM: number; lieux: number };

/** Du plus récent au plus ancien (date d'enregistrement, puis identifiant). */
export function trierParDate(trajets: readonly Trajet[]): Trajet[] {
  return [...trajets].sort((a, b) => b.creeLe.localeCompare(a.creeLe) || b.id - a.id);
}

export function vueTrajet(t: Trajet, maintenant: Date): VueTrajet {
  const cree = new Date(t.creeLe);
  const r = resumerTrajet(t.points, Number.isNaN(cree.getTime()) ? maintenant : cree);
  const aucuneAltitude = t.points.every((p) => p.altitude === null);
  const denivele = (m: number, signe: string) => (aucuneAltitude ? INCONNU : `${signe}${formaterMetres(m)}`);
  return {
    id: t.id,
    nom: t.nom,
    sousTitre: `${dateRelative(cree, maintenant)} · ${formaterNombrePoints(t.points.length)}`,
    stats: [
      { libelle: "Distance", valeur: formaterDistance(r.distanceM) },
      { libelle: "Durée", valeur: formaterDuree(r.dureeH) },
      { libelle: "D+", valeur: denivele(r.deniveleMonteeM, "+") },
      { libelle: "D−", valeur: denivele(r.deniveleDescenteM, "−") },
    ],
    resume: phraseResume(r, aucuneAltitude),
    points: t.points.map(({ lat, lon }) => ({ lat, lon })),
  };
}

/** Totaux réels de la base : trajets, distance, dénivelé positif connu, lieux. */
export function statsGlobales(trajets: readonly Trajet[], lieux: number): StatsGlobales {
  let distanceM = 0;
  let monteeM = 0;
  for (const t of trajets) {
    const r = resumerTrajet(t.points, new Date(0));
    distanceM += r.distanceM;
    monteeM += r.deniveleMonteeM;
  }
  return { trajets: trajets.length, distanceM, monteeM, lieux };
}
