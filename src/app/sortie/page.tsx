import { Suspense } from "react";
import { ContenuSortie } from "./contenu";

/** Chantier C4 : voir docs/SUJET.md. */
export default function PageSortie({ searchParams }: Readonly<PageProps<"/sortie">>) {
  return (
    <div>
      <h1 className="text-2xl font-bold">Préparer une sortie</h1>
      <p className="mt-2">Paquetage de sortie : tout est présent, opérationnel et chargé pour la durée prévue.</p>
      <Suspense fallback={<p>Lecture du paquetage…</p>}>
        <ContenuSortie searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
