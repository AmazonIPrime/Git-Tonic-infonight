import { Suspense } from "react";
import { TitrePage } from "@/components/ui/titre-page";
import { ContenuCockpit } from "./contenu";

/** Chantier C1 : voir docs/SUJET.md. Avant et pendant la sortie : puis-je partir, dois-je m'abriter, et l'essentiel en boîtes. */
export default function PageCockpit({ searchParams }: Readonly<PageProps<"/cockpit">>) {
  return (
    <div>
      <TitrePage titre="Cockpit" />
      <Suspense fallback={<p>Lecture de la météo…</p>}>
        <ContenuCockpit searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
