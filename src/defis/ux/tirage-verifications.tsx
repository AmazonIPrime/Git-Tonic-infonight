import { connection } from "next/server";
import { lireSortie } from "@/lib/domain/sortie";
import { reposer, tirer } from "./actions";
import { DerniereReponse, TableauDesCotes } from "./bilan";
import { CarteTiree } from "./carte-tiree";
import { coter, DEFAUSSE_MINUTES } from "./cotes";
import { BOUTON, ChampsSortie } from "./elements";
import type { Sortie } from "./paquet";
import { lireTable } from "./table";

type Parametres = Promise<Record<string, string | string[] | undefined>>;

function Jeu({ table, sortie }: Readonly<{ table: ReturnType<typeof lireTable>; sortie: Sortie | null }>) {
  const { paquet, pioche, enMain, enAttente, historique } = table;
  if (enAttente) {
    return (
      <form action={reposer} className="flex flex-col gap-2 rounded-2xl border-4 p-4">
        <p className="text-lg font-bold">Une carte d&apos;alerte est en main : indique durée et difficulté pour la reprendre.</p>
        <button className="py-2 underline">Reposer la carte sans répondre</button>
      </form>
    );
  }
  if (paquet.length === 0) return <p>Aucune carte : saisis ton équipement, le paquet est construit à partir de lui.</p>;
  if (enMain) return <CarteTiree {...enMain} cote={coter(enMain.carte, historique)} sortie={sortie} />;
  if (pioche.length === 0) {
    return (
      <p className="rounded-xl border-4 p-4 text-xl font-bold">
        Jackpot : tout le paquet est vérifié. Chaque carte revient en jeu {DEFAUSSE_MINUTES / 60} h après son contrôle.
      </p>
    );
  }
  const signalees = pioche.filter((c) => c.signalements.length > 0).length;
  return (
    <form action={tirer} className="flex flex-col gap-2">
      <ChampsSortie sortie={sortie} />
      <p>
        Pioche : {pioche.length} carte(s), dont {signalees} prioritaire(s). Défausse : {paquet.length - pioche.length}.
      </p>
      {!sortie && <p>Indique durée et difficulté : les alertes du calcul passeront en tête de la pioche.</p>}
      <button className={BOUTON}>
        <span aria-hidden="true">🂠 </span>Tirer une carte
      </button>
    </form>
  );
}

/** Défi « All in sur l'expérience utilisateur » : vérifier le paquetage une carte à la fois. */
export async function TirageVerifications({ searchParams }: Readonly<{ searchParams: Parametres }>) {
  await connection();
  const { heures, difficulte } = await searchParams;
  const sortie = lireSortie(heures, difficulte);
  const table = lireTable(sortie);
  return (
    <section aria-labelledby="titre-tirage" className="flex flex-col gap-3">
      <h2 id="titre-tirage" className="text-xl font-bold">Tirage de vérification</h2>
      <p>Trop fatigué pour tout relire ? Tire une carte, vérifie ce seul point de tes mains, réponds.</p>
      <p>
        <span aria-hidden="true">🪙 </span>
        <strong>Jetons : {table.historique.length}</strong>{" "}
        <span className="text-sm">(un par contrôle, quelle que soit la réponse ; aucune valeur d&apos;argent)</span>
      </p>
      <DerniereReponse paquet={table.paquet} historique={table.historique} />
      <Jeu table={table} sortie={sortie} />
      {table.paquet.length > 0 && <TableauDesCotes paquet={table.paquet} historique={table.historique} />}
    </section>
  );
}
