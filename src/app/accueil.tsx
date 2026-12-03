import { connection } from "next/server";
import { listerLieux, listerTrajets } from "@/lib/data/trajet";
import { CarteAccueil } from "./carte-accueil";

/** Lit en base les lieux et trajets enregistrés (lecture dynamique), puis rend la carte d'accueil. */
export async function ContenuAccueil() {
  await connection();
  const lieux = listerLieux();
  const traces = listerTrajets().map((t) => ({ id: t.id, points: t.points }));
  return <CarteAccueil lieux={lieux} traces={traces} />;
}
