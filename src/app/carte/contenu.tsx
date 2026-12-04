import { connection } from "next/server";
import { listerLieux, listerTrajets } from "@/lib/data/trajet";
import { lirePointParam } from "@/lib/domain/itineraire";
import { resumerTrajet } from "@/lib/domain/trajet";
import { EcranCarte, type TrajetCharge } from "./ecran";

type Parametres = PageProps<"/carte">["searchParams"];

const premier = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** Identifiant de trajet demandé (entier positif), null sinon. */
export function lireIdTrajet(v: string | undefined): number | null {
  const id = Number(v);
  return v !== undefined && Number.isInteger(id) && id > 0 ? id : null;
}

/**
 * Lit en base les lieux et trajets enregistrés (lecture dynamique) et les paramètres de l'adresse :
 * ?trajet=<id> (trajet à suivre, avec ses étapes), ?chercher=1 (recherche ouverte), ?vers=lat,lon (arrivée pré-remplie).
 */
export async function ContenuCarte({ searchParams }: Readonly<{ searchParams: Parametres }>) {
  await connection();
  const params = await searchParams;
  const id = lireIdTrajet(premier(params.trajet));
  const trajets = listerTrajets();
  const trouve = id === null ? undefined : trajets.find((t) => t.id === id);
  let trajet: TrajetCharge | null = null;
  if (trouve && trouve.points.length > 1) {
    const r = resumerTrajet(trouve.points, new Date(trouve.creeLe));
    trajet = {
      id: trouve.id,
      nom: trouve.nom,
      points: trouve.points.map((p) => ({ lat: p.lat, lon: p.lon })),
      resume: {
        distanceM: r.distanceM,
        deniveleMonteeM: r.deniveleMonteeM,
        deniveleDescenteM: r.deniveleDescenteM,
        dureeH: r.dureeH,
        altitudesIncompletes: r.altitudesIncompletes,
      },
      etapes: trouve.etapes,
    };
  }
  return (
    <EcranCarte
      lieux={listerLieux()}
      traces={trajets.map((t) => ({ id: t.id, points: t.points }))}
      trajet={trajet}
      trajetInconnu={id !== null && trajet === null}
      chercher={premier(params.chercher) === "1"}
      vers={lirePointParam(premier(params.vers) ?? null)}
    />
  );
}
