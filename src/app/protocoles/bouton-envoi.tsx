"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { BOUTON } from "./styles";

/** Bouton d'envoi d'un formulaire, désactivé pendant l'envoi pour éviter les doublons au double appui. */
export function BoutonEnvoi({ children, enCours }: Readonly<{ children: ReactNode; enCours: string }>) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={`${BOUTON} disabled:opacity-50`} disabled={pending}>
      {pending ? enCours : children}
    </button>
  );
}
