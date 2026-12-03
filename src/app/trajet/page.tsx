import { Suspense } from "react";
import { TitrePage } from "@/components/ui/titre-page";
import { ContenuTrajet } from "./contenu";

/** Planifier un trajet : carte, position GPS, points de passage, lieux de repère. Fondations, voir src/lib/domain/trajet.ts. */
export default function PageTrajet({ searchParams }: Readonly<PageProps<"/trajet">>) {
  return (
    <div>
      <TitrePage titre="Planifier un trajet" sousTitre="Trace ton trajet sur la carte : distance, dénivelé et temps de marche estimés." />
      <Suspense fallback={<p>Lecture des trajets…</p>}>
        <ContenuTrajet searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
