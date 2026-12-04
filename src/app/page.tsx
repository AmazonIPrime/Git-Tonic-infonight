import { Suspense } from "react";
import { ContenuAccueil } from "@/components/accueil/contenu";
import { EnteteAccueil, SqueletteAccueil } from "@/components/accueil/entete";

/**
 * Accueil : « Où aller ? » (recherche de la carte), statistiques réelles et historique des trajets en cartes.
 * La carte plein écran vit sur /carte ; chaque carte de trajet y mène avec ?trajet=<id> (tracé chargé, suivi GPS lancé).
 */
export default function PageAccueil() {
  return (
    <>
      <EnteteAccueil />
      <Suspense fallback={<SqueletteAccueil />}>
        <ContenuAccueil />
      </Suspense>
    </>
  );
}
