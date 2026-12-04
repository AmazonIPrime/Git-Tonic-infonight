import type { ReactNode } from "react";
import { Bouton } from "@/components/ui/bouton";
import { formaterDistanceNav, formaterDureeNav, formaterHeure } from "@/lib/domain/navigation";
import type { VueNavigation } from "./use-navigation";

/** Bloc collé en bas, au-dessus de la barre du téléphone. */
export const CADRE_BAS =
  "pointer-events-none fixed inset-x-0 bottom-0 z-40 pr-[max(0.75rem,env(safe-area-inset-right))] pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))]";

const INCONNU = "—";

/** Une mesure en gros chiffres ; un tiret si elle est inconnue (lu « inconnue »), jamais une valeur inventée. */
function Mesure({ libelle, valeur }: Readonly<{ libelle: string; valeur: string | null }>) {
  return (
    <div className="min-w-0">
      <dt className="text-sm font-medium text-encre-3">{libelle}</dt>
      <dd className="text-2xl font-semibold tracking-[-0.02em] text-encre tabular-nums">
        {valeur ?? (
          <>
            <span aria-hidden="true">{INCONNU}</span>
            <span className="sr-only">inconnue</span>
          </>
        )}
      </dd>
    </div>
  );
}

/**
 * Pied de navigation : distance et durée restantes, heure d'arrivée, progression, « Quitter ». `ajout` : action posée
 * à gauche de « Quitter » (« Ajouter une étape » en route), l'origine de la durée passe alors au-dessus.
 */
export function PiedNavigation({ vue, surQuitter, ajout }: Readonly<{ vue: VueNavigation; surQuitter: () => void; ajout?: ReactNode }>) {
  const pourcent = Math.round(Math.min(1, Math.max(0, vue.progression)) * 100);
  const e = vue.estimation;
  let source = "Durée inconnue : pas encore de vitesse.";
  if (e?.source === "mesuree") source = "Durée à ton allure actuelle.";
  else if (e?.source === "theorique") source = "Durée au pas prévu (pente comprise).";
  return (
    <div data-obstacle-carte="" className={CADRE_BAS}>
      <section aria-label="Trajet restant" className="pointer-events-auto mx-auto max-w-xl rounded-2xl border border-ligne bg-surface p-4 text-encre shadow-md">
        <div role="progressbar" aria-label="Progression" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pourcent} className="h-1.5 overflow-hidden rounded-full bg-creux">
          <div className="h-full rounded-full bg-encre-2" style={{ width: `${pourcent}%` }} />
        </div>
        <dl className="mt-3 grid grid-cols-3 gap-3">
          <Mesure libelle="Reste" valeur={vue.distanceRestanteM === null ? null : formaterDistanceNav(vue.distanceRestanteM)} />
          <Mesure libelle="Durée" valeur={e ? formaterDureeNav(e.dureeS) : null} />
          <Mesure libelle="Arrivée" valeur={e ? formaterHeure(e.heure) : null} />
        </dl>
        {ajout && <p className="mt-2 text-sm text-encre-3">{source}</p>}
        <div className={ajout ? "mt-2 flex items-start gap-2" : "mt-3 flex items-center justify-between gap-3"}>
          {ajout ? <div className="min-w-0 flex-1">{ajout}</div> : <p className="min-w-0 text-sm text-encre-3">{source}</p>}
          <Bouton variante="secondaire" icone="fermer" onClick={surQuitter}>
            Quitter
          </Bouton>
        </div>
      </section>
    </div>
  );
}
