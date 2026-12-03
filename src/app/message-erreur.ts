// Texte et logique communs à error.tsx et global-error.tsx.

export const TITRE_ERREUR = "Quelque chose n'a pas fonctionné";

export const MESSAGE_HORS_LIGNE =
  "Pas de réseau : attends son retour, puis réessaie. Ce que tu as déjà enregistré est conservé.";

export const MESSAGE_PAR_DEFAUT = "Rien n'est perdu : réessaie, ou reviens à l'accueil.";

/** Message à afficher sous le titre selon l'état du réseau. */
export function messageErreur(enLigne: boolean): string {
  return enLigne ? MESSAGE_PAR_DEFAUT : MESSAGE_HORS_LIGNE;
}

export const LIBELLE_REESSAYER = "Réessayer";

export const LIBELLE_ATTENTE_RESEAU = "Réessayer quand le réseau revient";

/**
 * Libellé du bouton de relance. Hors ligne, la relance de Next (router.refresh) se rabattrait
 * sur une navigation complète du navigateur et afficherait sa page « Aucune connexion » :
 * le bouton est alors désactivé et le dit.
 */
export function libelleRelance(enLigne: boolean): string {
  return enLigne ? LIBELLE_REESSAYER : LIBELLE_ATTENTE_RESEAU;
}

/** Identifiant de diagnostic posé par Next sur les erreurs serveur, s'il existe. */
export function digestErreur(erreur: unknown): string | undefined {
  if (erreur instanceof Error && "digest" in erreur && typeof erreur.digest === "string" && erreur.digest) {
    return erreur.digest;
  }
  return undefined;
}

/** Abonnement aux changements de réseau, pour useSyncExternalStore. */
export function surveillerReseau(prevenir: () => void): () => void {
  globalThis.addEventListener("online", prevenir);
  globalThis.addEventListener("offline", prevenir);
  return () => {
    globalThis.removeEventListener("online", prevenir);
    globalThis.removeEventListener("offline", prevenir);
  };
}

/** Seul `navigator.onLine === false` signifie « hors ligne » : sinon on suppose le réseau présent. */
export function estEnLigne(): boolean {
  return globalThis.navigator?.onLine !== false;
}
