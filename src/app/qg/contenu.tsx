import { connection } from "next/server";
import { listerSignesVie, listerTests, type SigneEnregistre, type TestLu } from "@/lib/data/qg";
import {
  INACTIVITE_MAX_MINUTES,
  LIBELLES_NIVEAU,
  evaluerEtat,
  type EtatExplorateur,
  type Statut,
  type TypeSigne,
} from "@/lib/domain/qg";
import { signalerBienEtre } from "./actions";
import { Activite } from "./activite";
import { TestVigilance } from "./test-vigilance";

const STATUTS: Record<Statut, { libelle: string; bordure: string }> = {
  ok: { libelle: "OK", bordure: "border-green-600" },
  surveiller: { libelle: "À SURVEILLER", bordure: "border-amber-500" },
  alerte: { libelle: "ALERTE", bordure: "border-red-600" },
};
const SIGNES: Record<TypeSigne, string> = {
  checkin: "« Je vais bien »",
  mouvement: "mouvement détecté",
  test: "test de vigilance",
};

/** Date ISO enregistrée en UTC, affichée sans conversion pour ne rien supposer du fuseau. */
function quand(date: string): string {
  return `${date.slice(8, 10)}/${date.slice(5, 7)} à ${date.slice(11, 16)} UTC`;
}

function EtatQg({ etat }: Readonly<{ etat: EtatExplorateur }>) {
  const { libelle, bordure } = STATUTS[etat.statut];
  return (
    <section aria-label="État de l'explorateur" className={`rounded border-8 p-4 ${bordure}`}>
      <p className="text-4xl font-bold">{libelle}</p>
      {etat.dernierSigne && (
        <p className="text-xl">
          Dernier signe de vie : {SIGNES[etat.dernierSigne.type]} le {quand(etat.dernierSigne.date)}, il y a{" "}
          {etat.minutesDepuis} min.
        </p>
      )}
      <ul className="list-disc pl-6">
        {etat.alertes.map((a) => (
          <li key={a} className="font-bold">
            {a}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-sm">Alerte si aucun signe de vie depuis {INACTIVITE_MAX_MINUTES} min ou si la vigilance est dégradée.</p>
    </section>
  );
}

function Historique({ tests, signes }: Readonly<{ tests: TestLu[]; signes: SigneEnregistre[] }>) {
  return (
    <>
      <h3 className="text-lg font-bold">Derniers tests de vigilance</h3>
      {tests.length === 0 && <p>Aucun test passé : lance le test de vigilance ci-dessus.</p>}
      <ul>
        {tests.map((t) => (
          <li key={t.id} className="border-b py-1">
            {quand(t.date)} : {t.tempsMedianMs} ms, {t.fauxDeparts} faux départ(s), vigilance {LIBELLES_NIVEAU[t.niveau]}
          </li>
        ))}
      </ul>
      <h3 className="text-lg font-bold">Derniers check-ins et mouvements</h3>
      {signes.length === 0 && <p>Aucun check-in ni mouvement enregistré : touche « Je vais bien ».</p>}
      <ul>
        {signes.map((s) => (
          <li key={s.id} className="border-b py-1">
            {quand(s.date)} : {SIGNES[s.type]}
            {s.intensite === null ? "" : ` (${s.intensite} m/s²)`}
          </li>
        ))}
      </ul>
    </>
  );
}

export async function ContenuQg() {
  await connection();
  const tests = listerTests();
  const signes = listerSignesVie();
  const etat = evaluerEtat(tests, signes, new Date());
  return (
    <div className="mt-4 flex max-w-md flex-col gap-8">
      <form action={signalerBienEtre}>
        <button className="w-full rounded border-4 px-4 py-8 text-3xl font-bold">Je vais bien</button>
      </form>
      <TestVigilance />
      <Activite />
      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">QG « Star Command »</h2>
        <EtatQg etat={etat} />
        <Historique tests={tests} signes={signes} />
      </section>
    </div>
  );
}
