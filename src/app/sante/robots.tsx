import { connection } from "next/server";
import { alertesRobotsActives, dernierEtatQrX16, historiqueRobots } from "@/lib/data/sante-robots";
import { lirePosition, type Position } from "@/lib/domain/cockpit";
import { dateLisible } from "@/lib/domain/sante";
import {
  BORNES_ROBOTS,
  decrire,
  decrireCloture,
  ETATS_QRX16,
  GRAVITES,
  LIBELLES_ETATS,
  LIBELLES_TYPES,
  SERPENT_A_VERIFIER_HEURES,
  TYPES_CH2019,
  type AlerteRobot,
  type SignalementRobotDate,
} from "@/lib/domain/sante-robots";
import { signaler, traiter } from "./actions";
import { BoutonEnvoi } from "./bouton-envoi";
import { CHAMP, ChampsPosition } from "./champs";

type AvecPosition = { position: Position | null };

function Choix({ nom, legende, options }: Readonly<{ nom: string; legende: string; options: readonly (readonly [string, string])[] }>) {
  return (
    <fieldset>
      <legend className="font-bold">{legende}</legend>
      {options.map(([valeur, libelle]) => (
        <label key={valeur} className="flex items-center gap-3 py-2">
          <input className="h-6 w-6" type="radio" name={nom} value={valeur} required /> {libelle}
        </label>
      ))}
    </fieldset>
  );
}

function Remarque() {
  return (
    <label>
      Remarque (facultatif)
      <input className={CHAMP} name="remarque" type="text" maxLength={BORNES_ROBOTS.remarqueCaracteres} />
    </label>
  );
}

function CarteAlerte({ alerte, position }: Readonly<{ alerte: AlerteRobot } & AvecPosition>) {
  const style = alerte.rouge ? "border-4 border-red-700 bg-red-100 text-red-900" : "border-2";
  return (
    <li className={`flex flex-col gap-2 rounded p-3 ${style}`}>
      <p className="text-lg font-bold">
        {alerte.rouge && "DANGER : "}
        {alerte.titre}
      </p>
      <p>Signalée le {dateLisible(alerte.signale)}</p>
      {alerte.ancienne && (
        <p className="font-bold">Ancienne, à vérifier : signalée il y a plus de {SERPENT_A_VERIFIER_HEURES} h.</p>
      )}
      <form action={traiter}>
        <input type="hidden" name="id" value={alerte.id} />
        <ChampsPosition position={position} />
        <BoutonEnvoi texte="Traité" />
      </form>
    </li>
  );
}

function FormulaireCH2019({ position, ouvert }: Readonly<AvecPosition & { ouvert: boolean }>) {
  return (
    <details open={ouvert} className="rounded border p-3">
      <summary className="py-2 text-lg font-bold">Signaler une alerte de CH2019 (robot du camp)</summary>
      <form action={signaler} className="flex flex-col gap-3">
        <input type="hidden" name="robot" value="CH2019" />
        <ChampsPosition position={position} />
        <Choix nom="type" legende="Ce que CH2019 a détecté" options={TYPES_CH2019.map((t) => [t, LIBELLES_TYPES[t]] as const)} />
        <label>
          Zone ou direction autour du camp
          <input className={CHAMP} name="zone" type="text" maxLength={BORNES_ROBOTS.zoneCaracteres} required />
        </label>
        <Choix nom="gravite" legende="Gravité" options={GRAVITES.map((g) => [g, g] as const)} />
        <Remarque />
        <BoutonEnvoi texte="Signaler" />
      </form>
    </details>
  );
}

function FormulaireQrX16({ position, ouvert }: Readonly<AvecPosition & { ouvert: boolean }>) {
  const { min, max } = BORNES_ROBOTS.batterie;
  return (
    <details open={ouvert} className="rounded border p-3">
      <summary className="py-2 text-lg font-bold">Saisir l&apos;état de QrX16 (mule)</summary>
      <form action={signaler} className="flex flex-col gap-3">
        <input type="hidden" name="robot" value="QrX16" />
        <ChampsPosition position={position} />
        <Choix nom="etat" legende="État affiché par QrX16" options={ETATS_QRX16.map((e) => [e, LIBELLES_ETATS[e]] as const)} />
        <label>
          Batterie en % (facultatif)
          <input className={CHAMP} name="batterie" type="number" min={min} max={max} step="1" />
        </label>
        <Remarque />
        <BoutonEnvoi texte="Enregistrer l'état" />
      </form>
    </details>
  );
}

export type DonneesRobots = {
  alertes: readonly AlerteRobot[];
  etatQrX16: SignalementRobotDate | null;
  historique: readonly SignalementRobotDate[];
};

/** Alertes des robots, saisies par l'explorateur à partir de l'écran ou de la radio du robot. */
export function BlocRobots({ alertes, etatQrX16, historique, erreur, position }: Readonly<DonneesRobots & AvecPosition & { erreur: boolean }>) {
  return (
    <section id="robots" aria-labelledby="titre-robots" className="flex flex-col gap-4">
      <h2 id="titre-robots" className="text-xl font-bold">
        Robots
      </h2>
      {erreur && (
        <p role="alert">
          Signalement refusé : choisis une option dans chaque liste, zone de 1 à {BORNES_ROBOTS.zoneCaracteres} caractères, batterie entière de{" "}
          {BORNES_ROBOTS.batterie.min} à {BORNES_ROBOTS.batterie.max} %.
        </p>
      )}
      {alertes.length === 0 ? (
        <p>Aucune alerte robot. Si CH2019 ou QrX16 affiche une alerte sur son écran ou à la radio, signale-la ci-dessous.</p>
      ) : (
        <ul aria-label="Alertes actives" className="flex flex-col gap-3">
          {alertes.map((a) => (
            <CarteAlerte key={a.id} alerte={a} position={position} />
          ))}
        </ul>
      )}
      <p>
        <strong>Dernier état connu de QrX16 : </strong>
        {etatQrX16 ? `${decrire(etatQrX16)} (saisi le ${dateLisible(etatQrX16.signale)})` : "aucun état saisi."}
      </p>
      <FormulaireCH2019 position={position} ouvert={erreur} />
      <FormulaireQrX16 position={position} ouvert={erreur} />
      <h3 className="font-bold">Historique des robots</h3>
      {historique.length === 0 && <p>Aucune alerte traitée.</p>}
      <ul>
        {historique.map((s) => (
          <li key={s.id} className="border-b py-1">
            {dateLisible(s.signale)} : {decrire(s)}, {decrireCloture(s)}
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Bloc Robots autonome : il ne lit que SQLite, jamais la météo. Dans son propre Suspense,
 * une alerte serpent s'affiche donc tout de suite, même quand Open-Meteo est injoignable.
 */
export async function ContenuRobots({ searchParams }: Readonly<{ searchParams: PageProps<"/sante">["searchParams"] }>) {
  await connection();
  const { lat, lon, erreur } = await searchParams;
  return (
    <BlocRobots
      alertes={alertesRobotsActives(new Date())}
      etatQrX16={dernierEtatQrX16()}
      historique={historiqueRobots()}
      erreur={erreur === "robot"}
      position={lirePosition(lat, lon)}
    />
  );
}
