import { getDb } from "@/lib/db/connexion";
import type { PointGps, PointTrajet } from "@/lib/domain/trajet";

export const TYPES_LIEU = ["camp", "helisurface", "repere"] as const;
export type TypeLieu = (typeof TYPES_LIEU)[number];
export type Lieu = PointGps & { id: number; nom: string; type: TypeLieu };
export type Trajet = { id: number; nom: string; creeLe: string; points: PointTrajet[] };

export function listerLieux(): Lieu[] {
  return getDb()
    .prepare("SELECT id, nom, type, lat, lon FROM lieux ORDER BY type, nom, id")
    .all()
    .map((l) => ({ id: Number(l.id), nom: l.nom as string, type: l.type as TypeLieu, lat: Number(l.lat), lon: Number(l.lon) }));
}

export function ajouterLieu(lieu: Omit<Lieu, "id">): number {
  const r = getDb().prepare("INSERT INTO lieux (nom, type, lat, lon) VALUES (?, ?, ?, ?)").run(lieu.nom, lieu.type, lieu.lat, lieu.lon);
  return Number(r.lastInsertRowid);
}

export function supprimerLieu(id: number): void {
  getDb().prepare("DELETE FROM lieux WHERE id = ?").run(id);
}

/** Enregistre un trajet et ses points dans une seule transaction. */
export function enregistrerTrajet(nom: string, points: readonly PointTrajet[]): number {
  const db = getDb();
  db.exec("BEGIN");
  try {
    const id = Number(db.prepare("INSERT INTO trajets (nom) VALUES (?)").run(nom).lastInsertRowid);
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
  const db = getDb();
  const points = db.prepare("SELECT lat, lon, altitude FROM points_trajet WHERE trajet_id = ? ORDER BY ordre");
  return db
    .prepare("SELECT id, nom, cree_le FROM trajets ORDER BY cree_le DESC, id DESC")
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
    }));
}

export function supprimerTrajet(id: number): void {
  getDb().prepare("DELETE FROM trajets WHERE id = ?").run(id);
}
