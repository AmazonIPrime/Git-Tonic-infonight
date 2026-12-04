import { useId } from "react";
import { Bouton } from "@/components/ui/bouton";
import { Icone } from "@/components/ui/icones";
import { CADRE_BAS } from "./pied-navigation";

/** Fin de navigation : message d'arrivée et bouton « Terminer » (à la place du pied). */
export function EcranArrivee({ nomArrivee = null, surTerminer }: Readonly<{ nomArrivee?: string | null; surTerminer: () => void }>) {
  const titre = useId();
  return (
    <div data-obstacle-carte="" className={CADRE_BAS}>
      <section aria-labelledby={titre} className="pointer-events-auto mx-auto max-w-xl rounded-2xl border border-ligne bg-surface p-5 text-encre shadow-md">
        <div className="flex items-center gap-3">
          <Icone nom="ok" taille={32} className="shrink-0 text-statut-ok" />
          <div className="min-w-0">
            <h2 id={titre} className="text-3xl font-semibold">
              Tu es arrivé
            </h2>
            {nomArrivee && <p className="truncate text-lg font-medium text-encre-2">{nomArrivee}</p>}
          </div>
        </div>
        <Bouton variante="primaire" taille="lg" pleineLargeur className="mt-4" onClick={surTerminer}>
          Terminer
        </Bouton>
      </section>
    </div>
  );
}
