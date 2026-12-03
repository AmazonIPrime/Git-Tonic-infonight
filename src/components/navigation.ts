import type { NomIcone } from "@/components/ui/icones";

export type EntreeNavigation = { readonly href: string; readonly titre: string; readonly resume: string; readonly icone: NomIcone };

export const ACCUEIL = { href: "/", titre: "Accueil", resume: "Vue d'ensemble", icone: "accueil" } as const satisfies EntreeNavigation;

/** La carte plein écran : GPS, itinéraire et météo en direct. */
export const CARTE = { href: "/carte", titre: "Carte", resume: "GPS, itinéraire et météo", icone: "localiser" } as const satisfies EntreeNavigation;

/** Routes des chantiers, posées d'avance pour que personne n'ait à modifier le layout. */
export const CHANTIERS = [
  { href: "/cockpit", titre: "Cockpit", chantier: "C1", resume: "Position, météo et alertes", icone: "boussole" },
  { href: "/sante", titre: "Environnement et santé", chantier: "C2", resume: "Chaleur et constantes", icone: "thermometre" },
  { href: "/protocoles", titre: "Protocoles et tâches", chantier: "C3", resume: "Protocoles et maintenance", icone: "liste" },
  { href: "/sortie", titre: "Préparer une sortie", chantier: "C4", resume: "Paquetage vérifié avant de partir", icone: "sac" },
  { href: "/trajet", titre: "Planifier un trajet", chantier: "C4", resume: "Carte, distance et dénivelé", icone: "trace" },
  { href: "/qg", titre: "Télé-assistance et QG", chantier: "C5", resume: "Vigilance suivie par le QG", icone: "signal" },
] as const satisfies readonly (EntreeNavigation & { readonly chantier: string })[];

/** Chantier de la page courante (la route ou une sous-route), undefined ailleurs (accueil, page inconnue). */
export function chantierCourant(chemin: string): EntreeNavigation | undefined {
  return CHANTIERS.find((c) => chemin === c.href || chemin.startsWith(`${c.href}/`));
}

/** Entrée de la page courante (la route ou une sous-route), l'accueil sinon. */
export function entreeCourante(chemin: string): EntreeNavigation {
  if (chemin === CARTE.href) return CARTE;
  return chantierCourant(chemin) ?? ACCUEIL;
}

/** Route du menu à marquer « page courante » : accueil, carte ou chantier ; aucune sur une page inconnue. */
export function routeCourante(chemin: string): string | undefined {
  if (chemin === ACCUEIL.href || chemin === CARTE.href) return chemin;
  return chantierCourant(chemin)?.href;
}
