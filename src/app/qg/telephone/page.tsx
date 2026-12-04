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
      <TitrePage
        titre="Ce téléphone"
        sousTitre="Télé-assistance de l'explorateur : ce que le QG Star Command reçoit de ce téléphone, et tes gestes vers lui."
        actions={
          <>
            <Link href="/qg" className={classesBouton()}>
              Star Command
            </Link>
            <Link href="/qg/vigilance" className={classesBouton()}>
              Test de vigilance
            </Link>
          </>
        }
      />
      <ReglagesTelephone />
    </div>
  );
}
