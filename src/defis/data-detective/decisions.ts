/** Journal des décisions du contrôle des doublons (table propre au défi Data Detective). */
import { listerEquipements, supprimerEquipement, type EquipementEnregistre } from "@/lib/data/sortie";
import { getDb } from "@/lib/db/connexion";
import { detecterDoublons, rejouer, type Choix, type Demande, type Rejeu, type Sortie } from "./doublons";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS controle_decisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  choix TEXT NOT NULL CHECK (choix IN ('corrigee', 'a_verifier')),
  motif TEXT NOT NULL,
  details TEXT NOT NULL
);
`;

/** Ce qui est figé au moment de la décision : les lignes complètes restent lisibles après correction. */
export type Details = Rejeu & {
  signature: string;
  lignes: EquipementEnregistre[];
  /** Numéro de la ligne gardée par la correction ; absent des décisions prises quand c'était la plus ancienne. */
  conservee?: number;
  sortie: Sortie | null;
};

export type Decision = { id: number; date: string; choix: Choix; motif: string; details: Details };

function base() {
  const db = getDb();
  db.exec(SCHEMA);
  return db;
}

/** De la plus récente à la plus ancienne. */
export function listerDecisions(): Decision[] {
  return base()
    .prepare("SELECT * FROM controle_decisions ORDER BY id DESC")
    .all()
    .map((l) => ({
      id: Number(l.id),
      date: l.date as string,
      choix: l.choix as Choix,
      motif: l.motif as string,
      details: JSON.parse(l.details as string) as Details,
    }));
}

/**
 * Enregistre la décision et, si la correction est acceptée, retire les lignes en trop.
 * Tout ou rien : aucune ligne ne disparaît sans sa copie dans le journal.
 * Renvoie false si l'anomalie n'existe plus (paquetage modifié entre-temps).
 */
export function appliquerDecision({ signature, choix, motif }: Demande, sortie: Sortie | null): boolean {
  const db = base();
  db.exec("BEGIN IMMEDIATE");
  try {
    const equipements = listerEquipements();
    const anomalie = detecterDoublons(equipements).find((a) => a.signature === signature);
    if (anomalie) {
      const { lignes, conservee } = anomalie;
      const details: Details = { signature, lignes, conservee: conservee.id, sortie, ...rejouer(equipements, anomalie, sortie) };
      db.prepare("INSERT INTO controle_decisions (choix, motif, details) VALUES (?, ?, ?)").run(
        choix,
        motif,
        JSON.stringify(details),
      );
      if (choix === "corrigee") for (const l of anomalie.retirees) supprimerEquipement(l.id);
    }
    db.exec("COMMIT");
    return anomalie !== undefined;
  } catch (erreur) {
    db.exec("ROLLBACK");
    throw erreur;
  }
}
