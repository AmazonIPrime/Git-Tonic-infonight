/** Routes des 5 chantiers, posées d'avance pour que personne n'ait à modifier le layout. */
export const CHANTIERS = [
  { href: "/cockpit", titre: "Cockpit", chantier: "C1" },
  { href: "/sante", titre: "Environnement et santé", chantier: "C2" },
  { href: "/protocoles", titre: "Protocoles et tâches", chantier: "C3" },
  { href: "/sortie", titre: "Préparer une sortie", chantier: "C4" },
  { href: "/trajet", titre: "Planifier un trajet", chantier: "C4" },
  { href: "/qg", titre: "Télé-assistance et QG", chantier: "C5" },
] as const;
