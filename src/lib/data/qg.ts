import { getDb } from "@/lib/db/connexion";
import type { NiveauVigilance, RelanceSansReponse, ResultatTest, SigneDeVie, TestEnregistre } from "@/lib/domain/qg";

export type SigneEnregistre = { id: number; date: string; type: "checkin" | "mouvement"; intensite: number | null };
export type TestLu = TestEnregistre & { id: number };
export type RelanceLue = RelanceSansReponse & { id: number };

/** Nombre de lignes d'historique montrées au QG. */
export const LIMITE_HISTORIQUE = 10;

export function enregistrerTest(test: ResultatTest, date: Date): void {
  getDb()
    .prepare("INSERT INTO tests_vigilance (date, temps_median_ms, faux_departs, niveau) VALUES (?, ?, ?, ?)")
    .run(date.toISOString(), test.tempsMedianMs, test.fauxDeparts, test.niveau);
}

export function enregistrerSigneVie(type: SigneEnregistre["type"], intensite: number | null, date: Date): void {
  getDb()
    .prepare("INSERT INTO signes_vie (date, type, intensite) VALUES (?, ?, ?)")
    .run(date.toISOString(), type, intensite);
}

export function listerTests(limite = LIMITE_HISTORIQUE): TestLu[] {
  const lignes = getDb().prepare("SELECT * FROM tests_vigilance ORDER BY date DESC, id DESC LIMIT ?").all(limite);
  return lignes.map((l) => ({
    id: Number(l.id),
    date: l.date as string,
    tempsMedianMs: Number(l.temps_median_ms),
    fauxDeparts: Number(l.faux_departs),
    niveau: l.niveau as NiveauVigilance,
  }));
}

export function listerSignesVie(limite = LIMITE_HISTORIQUE): SigneEnregistre[] {
  const lignes = getDb().prepare("SELECT * FROM signes_vie ORDER BY date DESC, id DESC LIMIT ?").all(limite);
  return lignes.map((l) => ({
    id: Number(l.id),
    date: l.date as string,
    type: l.type as SigneEnregistre["type"],
    intensite: l.intensite as number | null,
  }));
}

/** Date ISO du dernier mouvement enregistré, null s'il n'y en a pas. */
export function dateDernierMouvement(): string | null {
  const ligne = getDb().prepare("SELECT MAX(date) AS date FROM signes_vie WHERE type = 'mouvement'").get();
  return (ligne?.date as string | null | undefined) ?? null;
}

/**
 * Dernier signe de chaque type (au plus un check-in et un mouvement), pour évaluer l'état : un check-in qui lève une
 * relance reste vu même quand de nombreux mouvements l'ont suivi.
 */
export function derniersSignesParType(): SigneDeVie[] {
  const lignes = getDb().prepare("SELECT type, MAX(date) AS date FROM signes_vie GROUP BY type").all();
  return lignes.map((l) => ({ type: l.type as SigneEnregistre["type"], date: l.date as string }));
}

/** Relance « Tout va bien ? » restée sans réponse, signalée par le téléphone de l'explorateur. */
export function enregistrerRelance(date: Date): void {
  getDb().prepare("INSERT INTO relances_qg (date) VALUES (?)").run(date.toISOString());
}

export function listerRelances(limite = LIMITE_HISTORIQUE): RelanceLue[] {
  const lignes = getDb().prepare("SELECT * FROM relances_qg ORDER BY date DESC, id DESC LIMIT ?").all(limite);
  return lignes.map((l) => ({ id: Number(l.id), date: l.date as string }));
}
