import Link from "next/link";
import type { Metadata } from "next";
import { classesBouton } from "@/components/ui/bouton";
import { TitrePage } from "@/components/ui/titre-page";
import { ReglagesTelephone } from "@/components/teleassistance/reglages";

export const metadata: Metadata = { title: "Ce téléphone : télé-assistance" };

/** Chantier C5, côté explorateur : la télé-assistance de ce téléphone (réglages, Je vais bien, SOS, pause, contacts). */
export default function PageTelephone() {
  return (
    <div className="mx-auto max-w-3xl">
      <TitrePage titre="Ce téléphone" sousTitre="Tes gestes vers le QG Star Command, et ce qu'il reçoit de ce téléphone." />
      <ReglagesTelephone />
      <nav aria-label="Autres écrans de la télé-assistance" className="mt-6 flex flex-wrap gap-2">
        <Link href="/qg" className={classesBouton()}>
          Star Command
        </Link>
        <Link href="/qg/vigilance" className={classesBouton()}>
          Test de vigilance
        </Link>
      </nav>
    </div>
  );
}
