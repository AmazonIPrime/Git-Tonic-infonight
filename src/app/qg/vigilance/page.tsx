import Link from "next/link";
import { Suspense } from "react";
import { classesBouton } from "@/components/ui/bouton";
import { Icone } from "@/components/ui/icones";
import { TitrePage } from "@/components/ui/titre-page";
import { ContenuVigilance } from "./contenu";

/** Test de vigilance de l'explorateur : temps de réaction, comparé à sa propre moyenne, envoyé au QG. */
export default function PageVigilance() {
  return (
    <div className="mx-auto max-w-2xl">
      <TitrePage
        titre="Test de vigilance"
        sousTitre="Ton temps de réaction, comparé à ta propre moyenne et envoyé au QG."
        actions={
          <Link href="/qg" className={classesBouton()}>
            <Icone nom="retour" />
            Star Command
          </Link>
        }
      />
      <Suspense fallback={<div aria-busy="true" className="h-64 rounded-2xl border border-ligne bg-creux/60" />}>
        <ContenuVigilance />
      </Suspense>
    </div>
  );
}
