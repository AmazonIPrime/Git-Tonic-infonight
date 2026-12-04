/** La table de jeu : ce qui est saisi, ce qui a été répondu, la carte en main. */
import { listerEquipements } from "@/lib/data/sortie";
import { cartesATirer } from "./cotes";
import { lireCarteEnMain, listerObservations } from "./donnees";
import { construirePaquet, type Sortie } from "./paquet";

export function lireTable(sortie: Sortie | null, maintenant = Date.now()) {
  const paquet = construirePaquet(listerEquipements(), sortie);
  const historique = listerObservations();
  const main = lireCarteEnMain();
  // Une carte dont l'équipement a été retiré n'est plus en main.
  const carte = paquet.find((c) => c.cle === main?.cle);
  return {
    // Sans sortie, les alertes du calcul sont hors paquet : la carte reste en main, on ne la remplace pas.
    enAttente: !sortie && main?.cle.startsWith("alerte:") === true,
    paquet,
    historique,
    pioche: cartesATirer(paquet, historique, maintenant),
    enMain: main && carte ? { numero: main.numero, carte } : null,
  };
}
