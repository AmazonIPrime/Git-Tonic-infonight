// Texte et logique communs à error.tsx et global-error.tsx.

export const TITRE_ERREUR = "Quelque chose n'a pas fonctionné";

export const MESSAGE_HORS_LIGNE =
  "Pas de réseau : tes données déjà affichées restent valables, réessaie quand le réseau revient.";

export const MESSAGE_PAR_DEFAUT = "Rien n'est perdu : réessaie, ou reviens à l'accueil.";

/** Message à afficher sous le titre selon l'état du réseau. */
export function messageErreur(enLigne: boolean): string {
  return enLigne ? MESSAGE_PAR_DEFAUT : MESSAGE_HORS_LIGNE;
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
