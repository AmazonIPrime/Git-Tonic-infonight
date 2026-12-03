import Link from "next/link";
import { SlotCasino } from "@/defis/ux";

export default function PageCockpit() {
  return (
    <div>
      <h1 className="text-2xl font-bold">Cockpit explorateur</h1>
      <p className="mt-2">Position, météo, constantes et alertes arrivent ici.</p>
      <p className="mt-4">
        <Link href="/sortie" className="underline">Préparer une sortie</Link>
      </p>
      <SlotCasino contexte="cockpit" />
    </div>
  );
}
