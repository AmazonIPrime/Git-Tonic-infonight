"use client";

import { useFormStatus } from "react-dom";

/** Bouton d'envoi désactivé pendant l'envoi du formulaire, pour éviter les doubles saisies. */
export function BoutonEnvoi({ texte }: Readonly<{ texte: string }>) {
  const { pending } = useFormStatus();
  return (
    <button disabled={pending} className="rounded border-2 px-4 py-4 text-xl font-bold disabled:opacity-50">
      {pending ? "Envoi en cours…" : texte}
    </button>
  );
}
