import { Suspense } from "react";
import { ContenuCarte } from "./contenu";

/** Carte plein écran : GPS, recherche d'itinéraire, météo en direct. Le titre reste pour les lecteurs d'écran. */
export default function PageCarte({ searchParams }: Readonly<PageProps<"/carte">>) {
  return (
    <>
      <h1 className="sr-only">Carte</h1>
      <Suspense fallback={<p className="fixed inset-0 z-0 grid place-items-center bg-creux text-encre-2">Chargement de la carte…</p>}>
        <ContenuCarte searchParams={searchParams} />
      </Suspense>
    </>
  );
}
