import { Suspense } from "react";
import { ContenuCockpit } from "./contenu";

/** Chantier C1 : voir docs/SUJET.md. */
export default function PageCockpit({ searchParams }: Readonly<PageProps<"/cockpit">>) {
  return (
    <div>
      <h1 className="text-2xl font-bold">Cockpit</h1>
      <p className="mt-2">Position, météo et alertes.</p>
      <Suspense fallback={<p>Lecture de la météo…</p>}>
        <ContenuCockpit searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
