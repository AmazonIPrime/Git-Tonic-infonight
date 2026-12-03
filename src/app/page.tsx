import { Suspense } from "react";
import { ContenuAccueil } from "./accueil";

/** Accueil : la carte plein écran (voir carte-accueil.tsx). Le titre reste pour les lecteurs d'écran. */
export default function PageAccueil() {
  return (
    <>
      <h1 className="sr-only">Assistance numérique de l’explorateur</h1>
      <Suspense fallback={<p className="fixed inset-0 z-0 grid place-items-center bg-creux text-encre-2">Chargement de la carte…</p>}>
        <ContenuAccueil />
      </Suspense>
    </>
  );
}
