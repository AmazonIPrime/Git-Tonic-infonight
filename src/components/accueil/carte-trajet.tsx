import Link from "next/link";
import { classesBouton } from "@/components/ui/bouton";
import { cx } from "@/components/ui/classes";
import { Icone } from "@/components/ui/icones";
import { ApercuTrajet } from "./apercu-trajet";
import { lienGps } from "./constantes";
import { SupprimerTrajet } from "./supprimer-trajet";
import type { VueTrajet } from "./vue";

/**
 * Carte d'un trajet enregistré (historique de l'accueil), en boîte de 18 px : aperçu du tracé (grosse ligne bleue) en
 * bandeau arrondi, titre d'une ligne, ligne discrète (date, étapes), mesures en boîtes, puis « Lancer le GPS » (le seul
 * lien : /carte?trajet=<id>) et la corbeille (suppression confirmée). Rien à hydrater hors de la corbeille.
 * Mesures : deux par rangée sur téléphone, quatre quand la carte est assez large (requête de conteneur).
 */
export function CarteTrajet({ trajet }: Readonly<{ trajet: VueTrajet }>) {
  const idTitre = `trajet-${trajet.id}`;
  return (
    <article aria-labelledby={idTitre} className="@container flex h-full flex-col rounded-[1.125rem] border border-ligne bg-surface p-2 shadow-xs">
      <div className="relative h-40 shrink-0 overflow-hidden rounded-[0.875rem]">
        <ApercuTrajet points={trajet.points} etapes={trajet.etapes} />
      </div>
      <div className="flex flex-1 flex-col px-2 pt-3 pb-1">
        <h3 id={idTitre} title={trajet.nom} className="truncate text-lg leading-snug font-semibold tracking-[-0.01em]">
          {trajet.titre}
        </h3>
        {trajet.detail && (
          <p title={trajet.detail} className="truncate text-sm text-encre-2">
            {trajet.detail}
          </p>
        )}
        <p className="mt-0.5 text-sm text-encre-3">{trajet.sousTitre}</p>

        <dl aria-label="Mesures du trajet" className="mt-3 grid grid-cols-2 gap-2 @[30rem]:grid-cols-4">
          {trajet.stats.map((s) => (
            <div key={s.libelle} className="flex min-w-0 flex-col-reverse gap-0.5 rounded-xl border border-ligne bg-creux/50 px-3 py-2">
              <dt className="text-xs font-medium text-encre-3">{s.libelle}</dt>
              <dd className="text-xl leading-tight font-semibold tracking-[-0.02em] whitespace-nowrap tabular-nums">{s.valeur}</dd>
            </div>
          ))}
        </dl>
        {trajet.note && <p className="mt-2 text-sm text-encre-3">{trajet.note}</p>}

        <div className="mt-auto flex items-center gap-2 pt-4">
          <Link href={lienGps(trajet.id)} className={cx(classesBouton({ variante: "primaire" }), "min-w-0 flex-1")}>
            <Icone nom="localiser" />
            Lancer le GPS
            <span className="sr-only"> : {trajet.titre}</span>
          </Link>
          <SupprimerTrajet id={trajet.id} nom={trajet.titre} />
        </div>
      </div>
    </article>
  );
}
