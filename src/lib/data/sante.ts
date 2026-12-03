import { getDb } from "@/lib/db/connexion";
import { SYMPTOMES, type Constantes, type ConstantesDatees } from "@/lib/domain/sante";

/** Dernières saisies, la plus récente d'abord. */
export function listerConstantes(limite = 10): ConstantesDatees[] {
  const lignes = getDb().prepare("SELECT * FROM constantes ORDER BY saisie DESC, id DESC LIMIT ?").all(limite);
  return lignes.map((l) => ({
    id: Number(l.id),
    saisie: l.saisie as string,
    frequenceCardiaque: Number(l.frequence_cardiaque),
    eauLitres: Number(l.eau_litres),
    symptomes: SYMPTOMES.filter((s) => String(l.symptomes).split(",").includes(s)),
  }));
}

export function enregistrerConstantes(c: Constantes, saisie: string): void {
  getDb()
    .prepare("INSERT INTO constantes (saisie, frequence_cardiaque, eau_litres, symptomes) VALUES (?, ?, ?, ?)")
    .run(saisie, c.frequenceCardiaque, c.eauLitres, c.symptomes.join(","));
}
