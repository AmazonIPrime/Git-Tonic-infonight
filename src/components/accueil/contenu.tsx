import Link from "next/link";
import { connection } from "next/server";
import { formaterDistance } from "@/app/trajet/format";
import { classesBouton } from "@/components/ui/bouton";
import { cx } from "@/components/ui/classes";
import { listerLieux, listerTrajets } from "@/lib/data/trajet";
import { CarteTrajet } from "./carte-trajet";
import { GRILLE_HISTORIQUE, GRILLE_STATS, LIEN_RECHERCHE } from "./constantes";
import { formaterMetres } from "./textes";
import { statsGlobales, trierParDate, vueTrajet, type StatsGlobales } from "./vue";


function BoiteStat({ libelle, valeur }: Readonly<{ libelle: string; valeur: string }>) {
  return (
    <div className="flex flex-col-reverse gap-0.5 rounded-xl border border-ligne bg-surface px-4 py-3 shadow-xs">
      <dt className="text-xs font-medium text-encre-3">{libelle}</dt>
      <dd className="text-2xl leading-tight font-semibold tracking-[-0.02em] whitespace-nowrap tabular-nums">{valeur}</dd>
    </div>
  );
}

function Stats({ stats }: Readonly<{ stats: StatsGlobales }>) {
  return (
    <section aria-labelledby="titre-stats">
      <h2 id="titre-stats" className="sr-only">
        En chiffres
      </h2>
      <dl className={GRILLE_STATS}>
        <BoiteStat libelle={stats.trajets > 1 ? "Trajets" : "Trajet"} valeur={String(stats.trajets)} />
        <BoiteStat libelle="Distance totale" valeur={formaterDistance(stats.distanceM)} />
        <BoiteStat libelle="Dénivelé +" valeur={`+${formaterMetres(stats.monteeM)}`} />
        <BoiteStat libelle={stats.lieux > 1 ? "Lieux enregistrés" : "Lieu enregistré"} valeur={String(stats.lieux)} />
      </dl>
    </section>
  );
}

function Vide() {
  return (
    <div className="rounded-2xl border border-dashed border-ligne-forte px-5 py-8 text-center">
      <p className="text-lg font-semibold">Aucun trajet pour l’instant</p>
      <p className="mx-auto mt-1 max-w-[40ch] text-encre-2">Cherche une destination sur la carte : le trajet préparé apparaîtra ici.</p>
      <Link href={LIEN_RECHERCHE} className={cx(classesBouton({ variante: "primaire" }), "mt-5")}>
        Préparer un trajet
      </Link>
    </div>
  );
}

/** Lecture de la base (dynamique) : statistiques réelles et historique des trajets, du plus récent au plus ancien. */
export async function ContenuAccueil() {
  await connection();
  const trajets = trierParDate(listerTrajets());
  const lieux = listerLieux().length;
  const maintenant = new Date();

  return (
    <>
      {(trajets.length > 0 || lieux > 0) && <Stats stats={statsGlobales(trajets, lieux)} />}
      <section aria-labelledby="titre-historique" className="mt-8">
        <h2 id="titre-historique" className="mb-3 text-xl font-semibold">
          Historique
        </h2>
        {trajets.length === 0 ? (
          <Vide />
        ) : (
          <ul className={GRILLE_HISTORIQUE}>
            {trajets.map((t) => (
              <li key={t.id}>
                <CarteTrajet trajet={vueTrajet(t, maintenant)} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
