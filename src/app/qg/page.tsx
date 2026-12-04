import Link from "next/link";
import { Suspense } from "react";
import { classesBouton } from "@/components/ui/bouton";
import { Icone } from "@/components/ui/icones";
import { TitrePage } from "@/components/ui/titre-page";
import { ContenuQg } from "./contenu";

/** Squelette statique pendant la lecture de la base (rien ne clignote). */
function SqueletteQg() {
  const bloc = "rounded-2xl border border-ligne bg-creux/60";
  return (
    <div aria-busy="true" className="flex flex-col gap-4">
      <p className="sr-only">Lecture de l&apos;état de l&apos;explorateur…</p>
      <div className={`${bloc} h-24`} />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className={`${bloc} h-80`} />
        <div className={`${bloc} h-80`} />
      </div>
    </div>
  );
}

/** Chantier C5 : le QG central « Star Command » suit l'explorateur à distance (voir docs/SUJET.md). */
export default function PageQg() {
  return (
    <div>
      <TitrePage
        titre="Star Command"
        sousTitre="Télé-assistance de l'explorateur : est-il actif, conscient et réactif ?"
        actions={
          <>
            <Link href="/qg/telephone" className={classesBouton()}>
              <Icone nom="signal" />
              Ce téléphone
            </Link>
            <Link href="/qg/vigilance" className={classesBouton()}>
              <Icone nom="boussole" />
              Test de vigilance
            </Link>
          </>
        }
      />
      <Suspense fallback={<SqueletteQg />}>
        <ContenuQg />
      </Suspense>
    </div>
  );
}
