import Link from "next/link";
import { connection } from "next/server";
import { listerConstantes, obtenirConditions, type ConditionsRecues } from "@/lib/data/sante";
import { alertesRobotsActives, dernierEtatQrX16, historiqueRobots } from "@/lib/data/sante-robots";
import { lirePosition } from "@/lib/domain/cockpit";
import {
  constantesValides,
  dateLisible,
  evaluerRisque,
  jourDuDepart,
  remarquesReleve,
  type Jour,
  type Risque,
} from "@/lib/domain/sante";
import { FormulaireConstantes, HistoriqueConstantes } from "./constantes";
import { BlocRobots } from "./robots";

function BlocRisque({ risque }: Readonly<{ risque: Risque }>) {
  return (
    <section aria-label="Risque de coup de chaleur" className="rounded border-4 p-4">
      <p className="text-2xl font-bold">{risque.titre}</p>
      {risque.reporter && <p className="text-xl font-bold">REPORTER LE DÉPART</p>}
      {risque.recommandation && <p>{risque.recommandation}</p>}
      <h2 className="mt-3 font-bold">Règle de calcul : {risque.points} point(s)</h2>
      <ul className="list-disc pl-6">
        {risque.facteurs.map((f) => (
          <li key={f.nom}>
            {f.nom} : {f.valeur}, {f.points} point(s). {f.explication}
          </li>
        ))}
      </ul>
      {risque.manquantes.length > 0 && (
        <>
          <p className="mt-3 font-bold">Données manquantes, risque peut-être sous-estimé :</p>
          <ul className="list-disc pl-6">
            {risque.manquantes.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function BlocConditions({ meteo, aujourdhui }: Readonly<{ meteo: ConditionsRecues; aujourdhui: Jour | null }>) {
  return (
    <section>
      <h2 className="text-xl font-bold">Conditions des derniers jours et prévisions</h2>
      {!meteo.enDirect && <p role="alert">Source météo injoignable : dernier relevé reçu le {dateLisible(meteo.recu)}.</p>}
      <p>
        Position {meteo.position.lat}, {meteo.position.lon}.
      </p>
      <ul>
        {meteo.conditions.jours.map((j) => (
          <li key={j.date} className="border-b py-1">
            {j === aujourdhui ? <strong>Aujourd&apos;hui</strong> : j.date} : {j.temperatureMin} à {j.temperatureMax} °C, humidité {j.humiditeMin} à{" "}
            {j.humiditeMax} %, vent max {j.ventMax} km/h
          </li>
        ))}
      </ul>
    </section>
  );
}

function SansConditions({ position }: Readonly<{ position: boolean }>) {
  if (position) return <p role="alert">Météo injoignable et aucun relevé déjà reçu.</p>;
  return (
    <p>
      Aucune position connue : localise-toi dans le{" "}
      <Link href="/cockpit" className="font-bold underline">
        Cockpit
      </Link>
      , puis reviens ici.
    </p>
  );
}

export async function ContenuSante({ searchParams }: Readonly<{ searchParams: PageProps<"/sante">["searchParams"] }>) {
  await connection();
  const { lat, lon, erreur } = await searchParams;
  const position = lirePosition(lat, lon);
  const meteo = await obtenirConditions(position);
  const historique = listerConstantes();
  const maintenant = new Date();
  const aujourdhui = meteo ? jourDuDepart(meteo.conditions, maintenant) : null;
  const remarques = meteo ? remarquesReleve(meteo, maintenant) : [];
  const risque = evaluerRisque(aujourdhui, constantesValides(historique[0], maintenant), remarques);
  return (
    <div className="mt-4 flex max-w-md flex-col gap-8">
      <BlocRisque risque={risque} />
      <BlocRobots
        alertes={alertesRobotsActives(maintenant)}
        etatQrX16={dernierEtatQrX16()}
        historique={historiqueRobots()}
        erreur={erreur === "robot"}
        position={position}
      />
      {meteo ? <BlocConditions meteo={meteo} aujourdhui={aujourdhui} /> : <SansConditions position={position !== null} />}
      <FormulaireConstantes erreur={erreur === "saisie"} position={position} />
      <HistoriqueConstantes historique={historique} />
    </div>
  );
}
