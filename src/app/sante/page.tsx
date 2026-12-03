import { Suspense } from "react";
import { ContenuSante } from "./contenu";

/** Chantier C2 : voir docs/SUJET.md. */
export default function PageSante({ searchParams }: Readonly<PageProps<"/sante">>) {
  return (
    <div>
      <h1 className="text-2xl font-bold">Environnement et santé</h1>
      <p className="mt-2">Conditions des derniers jours, constantes et risque de coup de chaleur.</p>
      <Suspense fallback={<p>Lecture des conditions et des constantes…</p>}>
        <ContenuSante searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
