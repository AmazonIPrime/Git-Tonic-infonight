/** Tables du défi UX : la carte en main et les réponses réelles de l'explorateur. */
import { getDb } from "@/lib/db/connexion";
import type { Observation } from "./cotes";
import type { Carte, Genre } from "./paquet";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS ux_verifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  cle TEXT NOT NULL,
  genre TEXT NOT NULL,
  titre TEXT NOT NULL,
  probleme INTEGER NOT NULL CHECK (probleme IN (0, 1))
);
CREATE TABLE IF NOT EXISTS ux_carte_en_main (
  numero INTEGER PRIMARY KEY AUTOINCREMENT,
  cle TEXT NOT NULL
);
`;

export type CarteEnMain = { numero: number; cle: string };

function base() {
  const db = getDb();
  db.exec(SCHEMA);
  return db;
}

/** De la plus ancienne à la plus récente. */
export function listerObservations(): Observation[] {
  return base()
    .prepare("SELECT * FROM ux_verifications ORDER BY id")
    .all()
    .map((l) => ({
      cle: l.cle as string,
      genre: l.genre as Genre,
      titre: l.titre as string,
      probleme: l.probleme === 1,
      date: l.date as string,
    }));
}

export function lireCarteEnMain(): CarteEnMain | null {
  const ligne = base().prepare("SELECT numero, cle FROM ux_carte_en_main").get();
  return ligne ? { numero: Number(ligne.numero), cle: ligne.cle as string } : null;
}

export function reposerCarte(): void {
  base().exec("DELETE FROM ux_carte_en_main");
}

/** Une seule carte en main à la fois. Son numéro n'est jamais réutilisé. */
export function prendreCarte(cle: string): void {
  reposerCarte();
  base().prepare("INSERT INTO ux_carte_en_main (cle) VALUES (?)").run(cle);
}

/**
 * Enregistre la réponse et vide la main, tout ou rien.
 * Renvoie false si la carte n'est plus en main (double appui, autre onglet).
 */
export function enregistrerReponse(numero: number, carte: Carte, probleme: boolean, date = new Date()): boolean {
  const db = base();
  db.exec("BEGIN IMMEDIATE");
  try {
    const { changes } = db.prepare("DELETE FROM ux_carte_en_main WHERE numero = ? AND cle = ?").run(numero, carte.cle);
    if (changes) {
      db.prepare("INSERT INTO ux_verifications (date, cle, genre, titre, probleme) VALUES (?, ?, ?, ?, ?)").run(
        date.toISOString(),
        carte.cle,
        carte.genre,
        carte.titre,
        probleme ? 1 : 0,
      );
    }
    db.exec("COMMIT");
    return Boolean(changes);
  } catch (erreur) {
    db.exec("ROLLBACK");
    throw erreur;
  }
}
