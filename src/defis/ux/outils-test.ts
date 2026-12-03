import type { Equipement } from "@/lib/domain/sortie";
import type { Alea } from "./beta";
import type { Observation } from "./cotes";
import type { Carte } from "./paquet";

/** Réservé aux tests : suite pseudo-aléatoire reproductible (congruence linéaire). */
export function aleaReproductible(graine: number): Alea {
  let etat = graine >>> 0;
  return () => {
    etat = (Math.imul(etat, 1664525) + 1013904223) >>> 0;
    return (etat + 0.5) / 2 ** 32;
  };
}

export const radio: Equipement = {
  nom: "Radio",
  categorie: "communication",
  quantite: 1,
  operationnel: true,
  batterie: 40,
  autonomie: 10,
};

export const eau: Equipement = {
  nom: "Gourde",
  categorie: "eau",
  quantite: 2,
  operationnel: true,
  batterie: null,
  autonomie: null,
};

export function carte(cle: string, signalements: string[] = []): Carte {
  const [genre] = cle.split(":");
  return { cle, genre: genre as Carte["genre"], titre: cle, consigne: "Vérifie.", signalements };
}

export function observation(c: Carte, probleme: boolean, date = new Date().toISOString()): Observation {
  return { cle: c.cle, genre: c.genre, titre: c.titre, probleme, date };
}

export function formulaire(champs: Record<string, string>): FormData {
  const f = new FormData();
  for (const [cle, valeur] of Object.entries(champs)) f.set(cle, valeur);
  return f;
}
