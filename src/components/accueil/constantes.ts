/** Contrat d'adresses avec la carte plein écran (/carte) et grilles partagées par l'accueil et son squelette. */

/** Carte avec la recherche ouverte. */
export const LIEN_RECHERCHE = "/carte?chercher=1";
export const LIEN_CARTE = "/carte";

/** Carte qui charge ce trajet enregistré et lance le suivi GPS. */
export const lienGps = (id: number) => `/carte?trajet=${id}`;

/** Historique : une colonne sur téléphone, deux sur tablette, trois sur grand écran. */
export const GRILLE_HISTORIQUE = "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3";
/** Statistiques globales : deux colonnes sur téléphone, quatre dès la tablette. */
export const GRILLE_STATS = "grid grid-cols-2 gap-3 md:grid-cols-4";
