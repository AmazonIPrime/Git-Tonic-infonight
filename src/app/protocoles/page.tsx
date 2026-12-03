import { Suspense } from "react";
import { ContenuProtocoles } from "./contenu";

/** Chantier C3 : voir docs/SUJET.md. */
export default function PageProtocoles({ searchParams }: Readonly<PageProps<"/protocoles">>) {
  return (
    <div>
      <h1 className="text-2xl font-bold">Protocoles et tâches</h1>
      <p className="mt-2">Protocoles médicaux et techniques, tâches récurrentes et leur suivi.</p>
      <Suspense fallback={<p>Lecture des protocoles…</p>}>
        <ContenuProtocoles searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
