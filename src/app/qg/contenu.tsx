import { connection } from "next/server";
import {
  derniersSignesParType,
  listerRelances,
  listerSignesVie,
  listerTests,
  type RelanceLue,
  type SigneEnregistre,
  type TestLu,
} from "@/lib/data/qg";
import {
  INACTIVITE_MAX_MINUTES,
  LIBELLES_NIVEAU,
  evaluerEtat,
  type EtatExplorateur,
  type Statut,
  type TypeSigne,
} from "@/lib/domain/qg";
import { Activite } from "./activite";
import { AlerteSonore } from "./alerte-sonore";
import { BoutonBienEtre } from "./bouton-bien-etre";
import { Horodatage } from "./horodatage";
import { Rafraichisseur } from "./rafraichisseur";
import { Surveillance } from "./surveillance";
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

function EtatQg({ etat }: Readonly<{ etat: EtatExplorateur }>) {
  const { libelle, bordure } = STATUTS[etat.statut];
  return (
    <section aria-label="État de l'explorateur" className={`rounded border-8 p-4 ${bordure}`}>
      <p className="text-4xl font-bold">{libelle}</p>
      {etat.dernierSigne && (
        <p className="text-xl">
          Dernier signe de vie : {SIGNES[etat.dernierSigne.type]} le <Horodatage date={etat.dernierSigne.date} />, il y a{" "}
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
      <p className="mt-2 text-sm">Alerte si aucun signe de vie depuis {INACTIVITE_MAX_MINUTES} min, si l&apos;explorateur ne répond pas à la relance
        « Tout va bien ? » ou si la vigilance est dégradée.</p>
    </section>
  );
}

type ProprietesHistorique = { tests: TestLu[]; signes: SigneEnregistre[]; relances: RelanceLue[] };

function Historique({ tests, signes, relances }: Readonly<ProprietesHistorique>) {
  return (
    <>
      <h3 className="text-lg font-bold">Derniers tests de vigilance</h3>
      {tests.length === 0 && <p>Aucun test passé : lance le test de vigilance ci-dessus.</p>}
      <ul>
        {tests.map((t) => (
          <li key={t.id} className="border-b py-1">
            <Horodatage date={t.date} /> : {t.tempsMedianMs} ms, {t.fauxDeparts} faux départ(s), vigilance {LIBELLES_NIVEAU[t.niveau]}
          </li>
        ))}
      </ul>
      <h3 className="text-lg font-bold">Derniers check-ins et mouvements</h3>
      {signes.length === 0 && <p>Aucun check-in ni mouvement enregistré : touche « Je vais bien ».</p>}
      <ul>
        {signes.map((s) => (
          <li key={s.id} className="border-b py-1">
            <Horodatage date={s.date} /> : {SIGNES[s.type]}
            {s.intensite === null ? "" : ` (${s.intensite} m/s²)`}
          </li>
        ))}
      </ul>
      {relances.length > 0 && (
        <>
          <h3 className="text-lg font-bold">Relances « Tout va bien ? » restées sans réponse</h3>
          <ul>
            {relances.map((r) => (
              <li key={r.id} className="border-b py-1">
                <Horodatage date={r.date} /> : pas de réponse
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

export async function ContenuQg() {
  await connection();
  const tests = listerTests();
  const signes = listerSignesVie();
  const relances = listerRelances();
  const etat = evaluerEtat(tests, derniersSignesParType(), new Date(), relances);
  return (
    <div className="mt-4 flex max-w-md flex-col gap-8">
      <Rafraichisseur />
      <BoutonBienEtre />
      <Surveillance />
      <TestVigilance />
      <Activite />
      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">QG « Star Command »</h2>
        <EtatQg etat={etat} />
        <AlerteSonore statut={etat.statut} />
        <Historique tests={tests} signes={signes} relances={relances} />
      </section>
    </div>
  );
}
