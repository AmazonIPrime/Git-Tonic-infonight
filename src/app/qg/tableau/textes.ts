/**
 * Textes du tableau de bord du QG « Star Command » : fonctions pures, testées à part.
 * Aucune donnée inventée : sans valeur réelle, le texte le dit.
 */
import type { NiveauVigilance, Statut } from "@/lib/domain/qg";
import { LIBELLES_NIVEAU } from "@/lib/domain/qg";
import type { EntreeJournal, EtatConsolide, TendanceVigilance, TypeJournal } from "@/lib/domain/qg-contrat";
import type { Niveau as NiveauChaleur } from "@/lib/domain/sante";
import type { Niveau as NiveauUi } from "@/components/ui/niveaux";

/** Statut du QG : le mot affiché, le niveau visuel du kit et le ton de la boîte. */
export const STATUTS_QG: Record<Statut, { libelle: string; niveau: NiveauUi; ton: "surface" | "prudence" | "danger" }> = {
  ok: { libelle: "OK", niveau: "ok", ton: "surface" },
  surveiller: { libelle: "À SURVEILLER", niveau: "prudence", ton: "prudence" },
  alerte: { libelle: "ALERTE", niveau: "danger", ton: "danger" },
};

/** Risque de coup de chaleur (C2) vers les niveaux du kit : critique en danger, élevé et modéré en prudence. */
export const NIVEAUX_CHALEUR: Record<NiveauChaleur, NiveauUi> = {
  faible: "ok",
  modéré: "prudence",
  élevé: "prudence",
  critique: "danger",
};

export const NIVEAUX_VIGILANCE: Record<NiveauVigilance, NiveauUi> = { bonne: "ok", moyenne: "prudence", degradee: "danger" };

export const LIBELLES_SIGNE: Record<NonNullable<EtatConsolide["dernierSigne"]>["type"], string> = {
  checkin: "« Je vais bien »",
  mouvement: "mouvement détecté",
  test: "test de vigilance",
};

/** « 1 alerte », « 2 alertes » (pluriel en s). */
export function compter(n: number, mot: string): string {
  return `${n} ${mot}${n > 1 ? "s" : ""}`;
}

/** « à l'instant », « il y a 1 min », « il y a 2 h 05 ». */
export function ilYA(minutes: number): string {
  if (minutes < 1) return "à l'instant";
  if (minutes < 60) return `il y a ${minutes} min`;
  const heures = Math.floor(minutes / 60);
  const reste = minutes % 60;
  return reste === 0 ? `il y a ${heures} h` : `il y a ${heures} h ${String(reste).padStart(2, "0")}`;
}

/** « il y a 12 s » pour la fraîcheur du tableau, en minutes au-delà. */
export function ilYASecondes(secondes: number): string {
  if (secondes < 60) return `il y a ${Math.max(0, secondes)} s`;
  return ilYA(Math.floor(secondes / 60));
}

/** Batterie en pour cent, arrondie, et son état de charge (inconnu : on ne dit rien). */
export function texteBatterie(batterie: { niveau: number; enCharge: boolean | null }): string {
  const pourcent = `${Math.round(batterie.niveau * 100)} %`;
  if (batterie.enCharge === true) return `${pourcent}, en charge`;
  if (batterie.enCharge === false) return `${pourcent}, sur batterie`;
  return pourcent;
}

/** Comparaison du dernier test à la moyenne de l'explorateur ; null sans moyenne (moins de 3 tests précédents). */
export function texteEcart(tendance: Pick<TendanceVigilance, "moyenneMs" | "ecartPourcent">, personne: "ta" | "sa" = "sa"): string | null {
  const { moyenneMs, ecartPourcent } = tendance;
  if (moyenneMs === null || ecartPourcent === null) return null;
  const moyenne = `${personne} moyenne de ${Math.round(moyenneMs)} ms`;
  if (ecartPourcent > 0) return `${ecartPourcent} % plus lent que ${moyenne}`;
  if (ecartPourcent < 0) return `${-ecartPourcent} % plus rapide que ${moyenne}`;
  return `Identique à ${moyenne}`;
}

/** Description textuelle du mini-graphique (lecteur d'écran) : nombre de tests, étendue, dernier, référence. */
export function decrireTendance(tendance: Pick<TendanceVigilance, "serie" | "moyenneMs" | "ecartPourcent">): string {
  const { serie } = tendance;
  if (serie.length === 0) return "Aucun test de vigilance enregistré.";
  const dernier = serie.at(-1) as TendanceVigilance["serie"][number];
  const niveau = `vigilance ${LIBELLES_NIVEAU[dernier.niveau]}`;
  if (serie.length === 1) return `Un seul test de vigilance : ${dernier.tempsMedianMs} ms, ${niveau}.`;
  const temps = serie.map((m) => m.tempsMedianMs);
  const etendue = `de ${Math.min(...temps)} à ${Math.max(...temps)} ms`;
  const ecart = texteEcart(tendance);
  const fin = ecart === null ? "" : ` ${ecart}.`;
  return `${serie.length} derniers tests de vigilance, ${etendue}. Dernier : ${dernier.tempsMedianMs} ms, ${niveau}.${fin}`;
}

/* ------------------------------------------------------------------ Journal */

export const FILTRES_JOURNAL = ["tout", "alertes", "signes", "vigilance"] as const;
export type FiltreJournal = (typeof FILTRES_JOURNAL)[number];

/** Famille de chaque type d'entrée : un nouveau type dans le contrat casse la compilation ici, il faut le ranger. */
const FAMILLES: Record<TypeJournal, Exclude<FiltreJournal, "tout"> | null> = {
  checkin: "signes",
  mouvement: "signes",
  test: "vigilance",
  relance_sans_reponse: "alertes",
  sos: "alertes",
  sos_annule: "alertes",
  chute: "alertes",
  chute_annulee: "alertes",
  acquittement: "alertes",
  pause: null,
  reprise: null,
};

/** Entrées du journal retenues par le filtre ; « Alertes » garde aussi toute entrée grave, quel que soit son type. */
export function filtrerJournal(journal: readonly EntreeJournal[], filtre: FiltreJournal): EntreeJournal[] {
  if (filtre === "tout") return [...journal];
  return journal.filter((e) => FAMILLES[e.type] === filtre || (filtre === "alertes" && e.gravite === "alerte"));
}

/** Message de la liste vide, filtre compris. */
export function journalVide(filtre: FiltreJournal): string {
  switch (filtre) {
    case "alertes":
      return "Aucune alerte dans le journal.";
    case "signes":
      return "Aucun « Je vais bien » ni mouvement reçu.";
    case "vigilance":
      return "Aucun test de vigilance passé.";
    default:
      return "Le journal est vide : rien n'a encore été reçu du téléphone de l'explorateur.";
  }
}
