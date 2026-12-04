import { connection } from "next/server";
import { lireEtatConsolide } from "@/lib/data/qg-etat";
import { acquitterAlerteQg, cloreEvenementQg } from "./actions";
import { TableauDeBord } from "./tableau/tableau-de-bord";

/** Lecture de la base (dynamique) : l'état consolidé du moment, que le tableau de bord tient ensuite à jour. */
export async function ContenuQg() {
  await connection();
  const etat = await lireEtatConsolide();
  return <TableauDeBord etatInitial={etat} acquitter={acquitterAlerteQg} clore={cloreEvenementQg} />;
}
