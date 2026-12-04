import type { DatabaseSync } from "node:sqlite";
import { getDb } from "@/lib/db/connexion";
import { lireEtapesJson, serialiserEtapesJson, type Etape } from "@/lib/domain/etapes";
import type { PointGps, PointTrajet } from "@/lib/domain/trajet";

export const TYPES_LIEU = ["camp", "helisurface", "repere"] as const;
export type TypeLieu = (typeof TYPES_LIEU)[number];
export type Lieu = PointGps & { id: number; nom: string; type: TypeLieu };
export type Trajet = { id: number; nom: string; creeLe: string; points: PointTrajet[]; etapes: Etape[] };

/** Colonnes ajoutées après la première version des tables : ajoutées une fois aux bases qui ne les ont pas. */
const COLONNES_AJOUTEES = [
  { table: "trajets", colonne: "etapes", ajout: "ALTER TABLE trajets ADD COLUMN etapes TEXT NOT NULL DEFAULT '[]'" },
] as const;

const basesAJour = new WeakSet<DatabaseSync>();

/**
 * La base, avec les colonnes du chantier à jour. Idempotent, vérifié une fois par ouverture : SQLite n'a pas
 * « ADD COLUMN IF NOT EXISTS », et le schéma est rejoué à chaque ouverture. Un ADD COLUMN avec une valeur par défaut
 * constante est immédiat et garde les lignes existantes (elles valent « [] », aucune étape).
 */
function base(): DatabaseSync {
  const db = getDb();
  if (!basesAJour.has(db)) {
    const existe = db.prepare("SELECT 1 FROM pragma_table_info(?) WHERE name = ?");
    for (const c of COLONNES_AJOUTEES) if (!existe.get(c.table, c.colonne)) db.exec(c.ajout);
    basesAJour.add(db);
  }
  return db;
}

export function listerLieux(): Lieu[] {
  return base()
    .prepare("SELECT id, nom, type, lat, lon FROM lieux ORDER BY type, nom, id")
    .all()
    .map((l) => ({ id: Number(l.id), nom: l.nom as string, type: l.type as TypeLieu, lat: Number(l.lat), lon: Number(l.lon) }));
}

export function ajouterLieu(lieu: Omit<Lieu, "id">): number {
  const r = base().prepare("INSERT INTO lieux (nom, type, lat, lon) VALUES (?, ?, ?, ?)").run(lieu.nom, lieu.type, lieu.lat, lieu.lon);
  return Number(r.lastInsertRowid);
}

export function supprimerLieu(id: number): void {
  base().prepare("DELETE FROM lieux WHERE id = ?").run(id);
}

/** Enregistre un trajet, ses points et ses étapes (dans l'ordre) dans une seule transaction. */
export function enregistrerTrajet(nom: string, points: readonly PointTrajet[], etapes: readonly Etape[] = []): number {
  const db = base();
  db.exec("BEGIN");
  try {
    const id = Number(db.prepare("INSERT INTO trajets (nom, etapes) VALUES (?, ?)").run(nom, serialiserEtapesJson(etapes)).lastInsertRowid);
    const insertion = db.prepare("INSERT INTO points_trajet (trajet_id, ordre, lat, lon, altitude) VALUES (?, ?, ?, ?, ?)");
    points.forEach((p, ordre) => insertion.run(id, ordre, p.lat, p.lon, p.altitude));
    db.exec("COMMIT");
    return id;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

export function listerTrajets(): Trajet[] {
  const db = base();
  const points = db.prepare("SELECT lat, lon, altitude FROM points_trajet WHERE trajet_id = ? ORDER BY ordre");
  return db
    .prepare("SELECT id, nom, cree_le, etapes FROM trajets ORDER BY cree_le DESC, id DESC")
    .all()
    .map((t) => ({
      id: Number(t.id),
      nom: t.nom as string,
      creeLe: t.cree_le as string,
      points: points.all(t.id).map((p) => ({
        lat: Number(p.lat),
        lon: Number(p.lon),
        altitude: p.altitude === null ? null : Number(p.altitude),
      })),
      etapes: lireEtapesJson(t.etapes),
    }));
}

export function supprimerTrajet(id: number): void {
  base().prepare("DELETE FROM trajets WHERE id = ?").run(id);
}
