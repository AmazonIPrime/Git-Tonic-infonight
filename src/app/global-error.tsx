"use client";

import PageErreur from "./error";
import { TITRE_ERREUR } from "./message-erreur";
import "./globals.css";

type ProprietesErreurGlobale = Readonly<{
  error: unknown;
  retry: () => void;
}>;

// Remplace le layout racine quand celui-ci plante : fournit donc son propre <html> et <body>.
export default function ErreurGlobale({ error, retry }: ProprietesErreurGlobale) {
  return (
    <html lang="fr">
      <body className="px-6 py-6">
        <title>{TITRE_ERREUR}</title>
        <PageErreur error={error} retry={retry} />
      </body>
    </html>
  );
}
