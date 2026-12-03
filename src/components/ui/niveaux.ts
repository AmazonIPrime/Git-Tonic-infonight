import type { NomIcone } from "./icones";

/**
 * Niveaux d'alerte, partagés par Alerte, BadgeNiveau et Mesure.
 * Règle de sens :
 * - danger = risque physique (chaleur, statut ALERTE) : aplat terracotta plein, icône octogone ;
 * - prudence = attention et erreurs techniques (source injoignable, saisie incomplète) : teinte ambre bordée, icône triangle ;
 * - ok = tout va bien : teinte matcha, icône cercle coché ;
 * - info = renseignement neutre.
 * Danger et prudence ne sont qu'à 2,09:1 l'un de l'autre : toujours un mot ET une icône de forme distincte.
 */
export type Niveau = "danger" | "prudence" | "ok" | "info";

export type StyleNiveau = {
  libelle: string;
  icone: NomIcone;
  badge: string;
  alerte: string;
  titre: string;
  iconeClasse: string;
  role: "alert" | "status";
};

export const NIVEAUX: Record<Niveau, StyleNiveau> = {
  danger: { libelle: "Danger", icone: "danger", badge: "bg-danger-aplat text-white ring-1 ring-inset ring-danger-fonce", alerte: "border border-danger-fonce bg-danger-aplat text-white", titre: "", iconeClasse: "", role: "alert" },
  prudence: {
    libelle: "Prudence",
    icone: "prudence",
    badge: "bg-prudence-fond text-prudence-texte ring-1 ring-inset ring-prudence/60",
    alerte: "border border-prudence bg-prudence-fond text-encre",
    titre: "text-prudence-texte",
    iconeClasse: "text-prudence-texte",
    role: "alert",
  },
  ok: {
    libelle: "OK",
    icone: "ok",
    badge: "bg-ok-fond text-statut-ok ring-1 ring-inset ring-statut-ok/35",
    alerte: "border border-statut-ok/30 bg-ok-fond text-encre",
    titre: "text-statut-ok",
    iconeClasse: "text-statut-ok",
    role: "status",
  },
  info: { libelle: "Info", icone: "info", badge: "bg-creux text-encre-2", alerte: "border border-ligne bg-surface text-encre-2", titre: "text-encre", iconeClasse: "", role: "status" },
};
