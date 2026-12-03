import { Suspense } from "react";
import { ContenuQg } from "./contenu";

/** Chantier C5 : voir docs/SUJET.md. */
export default function PageQg() {
  return (
    <div>
      <h1 className="text-2xl font-bold">Télé-assistance et QG</h1>
      <p className="mt-2">Vigilance et activité de l&apos;explorateur, suivies par le QG.</p>
      <Suspense fallback={<p>Lecture de l&apos;état de l&apos;explorateur…</p>}>
        <ContenuQg />
      </Suspense>
    </div>
  );
}
