import { Suspense } from "react";
import { ContenuTrajet } from "./contenu";

/** Planifier un trajet : carte, position GPS, points de passage, lieux de repère. Fondations, voir src/lib/domain/trajet.ts. */
export default function PageTrajet({ searchParams }: Readonly<PageProps<"/trajet">>) {
  return (
    <div>
      <h1 className="text-2xl font-bold">Planifier un trajet</h1>
      <p className="mt-2">Trace ton trajet sur la carte : distance, dénivelé et temps de marche estimés.</p>
      <Suspense fallback={<p>Lecture des trajets…</p>}>
        <ContenuTrajet searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
