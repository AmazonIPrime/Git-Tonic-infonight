import type { Equipement } from "@/lib/domain/paquetage";

/** Données de démonstration, en attendant une vraie source (capteurs, base). */
export const equipementsDemo: readonly Equipement[] = [
  { id: "telephone-sat", nom: "Téléphone satellite", categorie: "communication", obligatoire: true, present: true, operationnel: true, charge: 85, autonomieHeures: 24 },
  { id: "radio", nom: "Radio VHF", categorie: "communication", obligatoire: true, present: true, operationnel: true, charge: 40, autonomieHeures: 12 },
  { id: "balise", nom: "Balise de détresse", categorie: "securite", obligatoire: true, present: true, operationnel: true, charge: 100, autonomieHeures: 48 },
  { id: "trousse", nom: "Trousse de secours", categorie: "securite", obligatoire: true, present: true, operationnel: true },
  { id: "eau", nom: "Eau (6 L)", categorie: "eau", obligatoire: true, present: true, operationnel: true },
  { id: "rations", nom: "Rations du jour", categorie: "vivres", obligatoire: true, present: false, operationnel: true },
  { id: "drone", nom: "Drone de reconnaissance", categorie: "technique", obligatoire: false, present: true, operationnel: false, charge: 60, autonomieHeures: 1 },
];
