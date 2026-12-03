import { Suspense } from "react";
import { ContenuSante } from "./contenu";
import { ContenuRobots } from "./robots";

/** Chantier C2 : voir docs/SUJET.md. */
export default function PageSante({ searchParams }: Readonly<PageProps<"/sante">>) {
  return (
    <div>
      <h1 className="text-2xl font-bold">Environnement et santé</h1>
      <p className="mt-2">Conditions des derniers jours, constantes, risque de coup de chaleur et alertes des robots.</p>
      <div className="mt-4 flex max-w-md flex-col gap-8">
        <Suspense fallback={<p>Lecture des alertes des robots…</p>}>
          <ContenuRobots searchParams={searchParams} />
        </Suspense>
        <Suspense fallback={<p>Lecture des conditions et des constantes…</p>}>
          <ContenuSante searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}
