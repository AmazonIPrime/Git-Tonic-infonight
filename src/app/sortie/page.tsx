import { Suspense } from "react";
import { lireSortie } from "@/lib/domain/sortie";
import { BatterieTelephone } from "./batterie";
import { ContenuSortie } from "./contenu";

type ParametresSortie = Readonly<{ searchParams: PageProps<"/sortie">["searchParams"] }>;

/** Durée choisie dans le formulaire de la page (même lecture que le verdict du paquetage). */
async function BatterieDeLaSortie({ searchParams }: ParametresSortie) {
  const { heures, difficulte } = await searchParams;
  return <BatterieTelephone heuresPrevues={lireSortie(heures, difficulte)?.heures ?? null} />;
}

/** Chantier C4 : voir docs/SUJET.md. */
export default function PageSortie({ searchParams }: Readonly<PageProps<"/sortie">>) {
  return (
    <div>
      <h1 className="text-2xl font-bold">Préparer une sortie</h1>
      <p className="mt-2">Paquetage de sortie : tout est présent, opérationnel et chargé pour la durée prévue.</p>
      <Suspense fallback={<p>Lecture du paquetage…</p>}>
        <ContenuSortie searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<p>Lecture de la batterie…</p>}>
        <BatterieDeLaSortie searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
