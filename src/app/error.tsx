"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import {
  digestErreur,
  estEnLigne,
  libelleRelance,
  messageErreur,
  surveillerReseau,
  TITRE_ERREUR,
} from "./message-erreur";

type ProprietesErreur = Readonly<{
  error: unknown;
  retry: () => void;
}>;

// Au rendu serveur, on ne connaît pas le réseau du téléphone : on suppose qu'il est là.
const enLigneCoteServeur = () => true;

// Hors ligne, suivre le lien provoquerait une navigation complète vers la page « Aucune connexion »
// du navigateur : on affiche alors un texte inactif à la place du lien.
function LienAccueil({ actif }: Readonly<{ actif: boolean }>) {
  if (!actif) {
    return (
      <span aria-disabled="true" className="block text-center text-lg opacity-50">
        Retour à l&apos;accueil
      </span>
    );
  }
  return (
    <Link href="/" className="block text-center text-lg underline">
      Retour à l&apos;accueil
    </Link>
  );
}

export default function PageErreur({ error, retry }: ProprietesErreur) {
  const enLigne = useSyncExternalStore(surveillerReseau, estEnLigne, enLigneCoteServeur);
  // La zone d'erreur ne se réinitialise que si le chemin change : sur l'accueil, le lien ne ferait rien.
  const surAccueil = usePathname() === "/";
  const digest = digestErreur(error);

  return (
    <div role="alert" className="mx-auto max-w-md space-y-6">
      <h1 className="text-2xl font-bold">{TITRE_ERREUR}</h1>
      <p className="text-lg">{messageErreur(enLigne)}</p>
      <button
        type="button"
        disabled={!enLigne}
        onClick={() => retry()}
        className="w-full rounded border-2 px-4 py-4 text-xl font-bold disabled:opacity-50"
      >
        {libelleRelance(enLigne)}
      </button>
      {!surAccueil && <LienAccueil actif={enLigne} />}
      {digest && <p className="text-xs opacity-70">Code de diagnostic : {digest}</p>}
    </div>
  );
}
