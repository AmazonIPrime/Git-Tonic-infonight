import { connection } from "next/server";
import { obtenirMeteo, type Meteo } from "@/lib/data/cockpit";
import { alertes, distanceKm, lirePosition, SEUILS, type Position } from "@/lib/domain/cockpit";
import { BoutonPosition } from "./bouton-position";

const CHAMP = "block w-full rounded border p-3 bg-background";

/** Hors direct, seules les heures encore à venir comptent : on n'annonce pas 12 h de calme. */
function sansAlerte({ enDirect, releve }: Meteo): string {
  return enDirect ? "Aucune alerte météo sur 12 h." : `Aucune alerte sur les ${releve.previsions.length} h de prévision encore valables.`;
}

function Tableau({ meteo }: Readonly<{ meteo: Meteo }>) {
  const { actuel, previsions } = meteo.releve;
  const dangers = alertes(meteo.releve);
  return (
    <>
      {!meteo.enDirect && <p role="alert">Source météo injoignable : dernière donnée reçue le {meteo.recu} (UTC).</p>}
      <section aria-label="Alertes" className="rounded border-4 p-4">
        {dangers.length === 0 ? <p>{sansAlerte(meteo)}</p> : dangers.map((d) => <p key={d} className="font-bold">{d}</p>)}
      </section>
      <section aria-label="Météo actuelle">
        {meteo.releve.actuelPerime && <p className="font-bold">Mesure ancienne, ne décrit plus le temps actuel :</p>}
        <p className="text-5xl font-bold">{actuel.temperature} °C</p>
        <p>Humidité {actuel.humidite} %, vent {actuel.vent} km/h.</p>
        <p>
          Position {meteo.position.lat}, {meteo.position.lon}. Heure locale du relevé : {actuel.heure.slice(11, 16)}.
        </p>
      </section>
      <section>
        <h2 className="text-xl font-bold">Heures suivantes</h2>
        {previsions.length === 0 && <p>Plus aucune prévision valable.</p>}
        <ul>
          {previsions.map((p) => (
            <li key={p.heure} className="border-b py-1">
              {p.heure.slice(11, 16)} : {p.temperature} °C, vent {p.vent} km/h
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

/** La dernière donnée reçue peut venir d'ailleurs : ses alertes ne valent pas pour ici. */
function AutreLieu({ ici, releve }: Readonly<{ ici: Position; releve: Position }>) {
  const km = distanceKm(ici, releve);
  if (km < SEUILS.autreLieuKm) return null;
  return (
    <p role="alert" className="rounded border-4 p-4 font-bold">
      Météo et alertes ci-dessous ne décrivent pas ta position : le relevé a été pris à {Math.round(km)} km.
    </p>
  );
}

export async function ContenuCockpit({ searchParams }: Readonly<{ searchParams: PageProps<"/cockpit">["searchParams"] }>) {
  await connection();
  const { lat, lon } = await searchParams;
  const position = lirePosition(lat, lon);
  const meteo = position ? await obtenirMeteo(position) : null;
  return (
    <div className="mt-4 flex max-w-md flex-col gap-6">
      <BoutonPosition />
      {!position && <p>Donne ta position pour voir la météo et les alertes.</p>}
      {position && !meteo && <p role="alert">Météo injoignable et aucune donnée déjà reçue.</p>}
      {position && meteo && <AutreLieu ici={position} releve={meteo.position} />}
      {meteo && <Tableau meteo={meteo} />}
      <details>
        <summary>Saisir la position à la main</summary>
        <form className="mt-2 flex flex-col gap-3">
          <label>
            Latitude
            <input className={CHAMP} name="lat" type="number" step="any" min="-90" max="90" required />
          </label>
          <label>
            Longitude
            <input className={CHAMP} name="lon" type="number" step="any" min="-180" max="180" required />
          </label>
          <button className="rounded border-2 px-4 py-3 font-bold">Voir la météo</button>
        </form>
      </details>
    </div>
  );
}
