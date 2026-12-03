import type { SQLOutputValue } from "node:sqlite";
import { getDb } from "@/lib/db/connexion";
import {
  alertesActives,
  type AlerteRobot,
  type EtatQrX16,
  type Gravite,
  type Motif,
  type SignalementRobot,
  type SignalementRobotDate,
  type TypeCH2019,
} from "@/lib/domain/sante-robots";

type Ligne = Record<string, SQLOutputValue>;

const texteOuNull = (v: SQLOutputValue) => (v === null ? null : String(v));

function lireLigne(l: Ligne): SignalementRobotDate {
  const commun = {
    id: Number(l.id),
    signale: String(l.signale),
    remarque: String(l.remarque),
    cloture: texteOuNull(l.cloture),
    motif: texteOuNull(l.motif) as Motif | null,
  };
  if (l.robot === "CH2019") {
    return { ...commun, robot: "CH2019", type: l.type as TypeCH2019, zone: String(l.zone), gravite: l.gravite as Gravite };
  }
  return { ...commun, robot: "QrX16", etat: l.etat as EtatQrX16, batterie: l.batterie === null ? null : Number(l.batterie) };
}

/**
 * Enregistre ce que l'explorateur a lu sur le robot, à l'heure du serveur.
 * Un nouvel état de QrX16 remplace le précédent encore ouvert : il passe dans l'historique (motif « remplace »).
 */
export function enregistrerSignalement(s: SignalementRobot, signale: string): void {
  const db = getDb();
  db.exec("BEGIN");
  try {
    if (s.robot === "QrX16") {
      db.prepare("UPDATE signalements_robots SET cloture = ?, motif = 'remplace' WHERE robot = 'QrX16' AND cloture IS NULL").run(signale);
    }
    const ch = s.robot === "CH2019" ? s : null;
    const qr = s.robot === "QrX16" ? s : null;
    db.prepare(
      "INSERT INTO signalements_robots (robot, signale, type, zone, gravite, etat, batterie, remarque) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    ).run(s.robot, signale, ch?.type ?? null, ch?.zone ?? null, ch?.gravite ?? null, qr?.etat ?? null, qr?.batterie ?? null, s.remarque);
    db.exec("COMMIT");
  } catch (erreur) {
    db.exec("ROLLBACK");
    throw erreur;
  }
}

/**
 * Acquitte une alerte encore ouverte ; false si elle n'existe pas, est déjà clôturée (double envoi)
 * ou n'est pas une alerte : l'état « opérationnel » de QrX16 reste le dernier état connu.
 */
export function acquitterAlerte(id: number, traite: string): boolean {
  const resultat = getDb()
    .prepare(
      "UPDATE signalements_robots SET cloture = ?, motif = 'traite' WHERE id = ? AND cloture IS NULL AND NOT (robot = 'QrX16' AND etat = 'operationnel')",
    )
    .run(traite, id);
  return Number(resultat.changes) > 0;
}

/** Alertes des robots non traitées, la plus grave d'abord. Réutilisable par le cockpit et le QG. */
export function alertesRobotsActives(maintenant: Date = new Date()): AlerteRobot[] {
  const lignes = getDb().prepare("SELECT * FROM signalements_robots WHERE cloture IS NULL").all();
  return alertesActives(lignes.map(lireLigne), maintenant);
}

/** Signalements passés dans l'historique (traités ou remplacés), le plus récemment clôturé d'abord. */
export function historiqueRobots(limite = 10): SignalementRobotDate[] {
  const lignes = getDb()
    .prepare("SELECT * FROM signalements_robots WHERE cloture IS NOT NULL ORDER BY cloture DESC, id DESC LIMIT ?")
    .all(limite);
  return lignes.map(lireLigne);
}

/** Dernier état saisi pour QrX16, même acquitté ; null si aucun. */
export function dernierEtatQrX16(): SignalementRobotDate | null {
  const l = getDb().prepare("SELECT * FROM signalements_robots WHERE robot = 'QrX16' ORDER BY signale DESC, id DESC LIMIT 1").get();
  return l ? lireLigne(l) : null;
}
