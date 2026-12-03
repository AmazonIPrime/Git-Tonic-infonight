import { getDb } from "@/lib/db/connexion";
import type { Categorie, Equipement } from "@/lib/domain/sortie";

export type EquipementEnregistre = Equipement & { id: number };

export function listerEquipements(): EquipementEnregistre[] {
  const lignes = getDb().prepare("SELECT * FROM equipements ORDER BY categorie, nom, id").all();
  return lignes.map((l) => ({
    id: Number(l.id),
    nom: l.nom as string,
    categorie: l.categorie as Categorie,
    quantite: Number(l.quantite),
    operationnel: l.operationnel === 1,
    batterie: l.batterie as number | null,
    autonomie: l.autonomie as number | null,
  }));
}

export function ajouterEquipement(e: Equipement): void {
  getDb()
    .prepare("INSERT INTO equipements (nom, categorie, quantite, operationnel, batterie, autonomie) VALUES (?, ?, ?, ?, ?, ?)")
    .run(e.nom, e.categorie, e.quantite, e.operationnel ? 1 : 0, e.batterie, e.autonomie);
}

export function supprimerEquipement(id: number): void {
  getDb().prepare("DELETE FROM equipements WHERE id = ?").run(id);
}
