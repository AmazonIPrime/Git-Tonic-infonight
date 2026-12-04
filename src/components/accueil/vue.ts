/** Passage des trajets enregistrés (base) à ce qu'affiche l'accueil. Pur : la date courante est un paramètre. */
import { formaterDistance, formaterDuree } from "@/app/trajet/format";
import type { Trajet } from "@/lib/data/trajet";
import { resumerTrajet, type PointGps } from "@/lib/domain/trajet";
import { dateRelative, formaterMetres, formaterNombreEtapes, noteAltitudes } from "./textes";
import { titreTrajet } from "./titre-trajet";

/** Valeur absente (aucune altitude connue) : jamais de zéro inventé. */
export const INCONNU = "—";

export type StatTrajet = { libelle: string; valeur: string };
export type VueTrajet = {
  id: number;
  /** Nom enregistré, tel quel. */
  nom: string;
  /** Titre d'une ligne : le nom, ou « Lieu A → Lieu B » si le nom est une adresse brute. */
  titre: string;
  /** Nom complet quand le titre l'a raccourci, null sinon. */
  detail: string | null;
  /** Ligne discrète : « hier · 2 étapes », ou la date seule sans étape (la distance est dans les stats). */
  sousTitre: string;
  stats: StatTrajet[];
  /** Réserve si des altitudes manquent, null sinon. */
  note: string | null;
  points: PointGps[];
  /** Étapes de passage, dans l'ordre (pastilles numérotées de l'aperçu). */
  etapes: PointGps[];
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
  // Arrondi à 0 : « 0 m », jamais « −0 m ».
  const denivele = (m: number, signe: string) => {
    if (aucuneAltitude) return INCONNU;
    return Math.round(m) === 0 ? formaterMetres(0) : `${signe}${formaterMetres(m)}`;
  };
  return {
    id: t.id,
    nom: t.nom,
    ...titreTrajet(t.nom),
    // Les étapes sont les points de passage choisis (pastilles de l'aperçu), pas les points du tracé.
    sousTitre: t.etapes.length > 0 ? `${dateRelative(cree, maintenant)} · ${formaterNombreEtapes(t.etapes.length)}` : dateRelative(cree, maintenant),
    stats: [
      { libelle: "Distance", valeur: formaterDistance(r.distanceM) },
      { libelle: "Durée", valeur: formaterDuree(r.dureeH) },
      { libelle: "D+", valeur: denivele(r.deniveleMonteeM, "+") },
      { libelle: "D−", valeur: denivele(r.deniveleDescenteM, "−") },
    ],
    note: noteAltitudes(r, aucuneAltitude),
    points: t.points.map(({ lat, lon }) => ({ lat, lon })),
    etapes: t.etapes.map(({ lat, lon }) => ({ lat, lon })),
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
