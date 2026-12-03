import type { Equipement } from "@/lib/domain/sortie";

/** Réservé aux tests : équipements factices. */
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
