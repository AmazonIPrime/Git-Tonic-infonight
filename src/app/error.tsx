"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { digestErreur, estEnLigne, messageErreur, surveillerReseau, TITRE_ERREUR } from "./message-erreur";

type ProprietesErreur = Readonly<{
  error: unknown;
  retry: () => void;
}>;

// Au rendu serveur, on ne connaît pas le réseau du téléphone : on suppose qu'il est là.
const enLigneCoteServeur = () => true;

export default function PageErreur({ error, retry }: ProprietesErreur) {
  const enLigne = useSyncExternalStore(surveillerReseau, estEnLigne, enLigneCoteServeur);
  const digest = digestErreur(error);

  return (
    <div role="alert" className="mx-auto max-w-md space-y-6">
      <h1 className="text-2xl font-bold">{TITRE_ERREUR}</h1>
      <p className="text-lg">{messageErreur(enLigne)}</p>
      <button type="button" onClick={() => retry()} className="w-full rounded border-2 px-4 py-4 text-xl font-bold">
        Réessayer
      </button>
      <Link href="/" className="block text-center text-lg underline">
        Retour à l&apos;accueil
      </Link>
      {digest && <p className="text-xs opacity-70">Code de diagnostic : {digest}</p>}
    </div>
  );
}
