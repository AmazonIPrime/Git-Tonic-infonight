import Link from "next/link";
import { classesBouton } from "@/components/ui/bouton";
import type { MeteoRecue } from "@/lib/domain/cockpit";
import { besoinEau } from "@/lib/domain/cockpit-synthese";
import { dateLisible, type ConstantesDatees, type Risque } from "@/lib/domain/sante";
import { BoiteCockpit, Chiffre, GRILLE_CHIFFRES } from "./boite-cockpit";
import { nombre, nombreOuNull, sourceMeteo } from "./format";

/**
 * Eau et chaleur : besoin en eau estimé avec la règle de la page Santé, indice de chaleur du jour, eau déjà bue (saisie).
 * `constantes` : la dernière saisie si elle est assez récente, sinon null.
 */
export function BoiteEau({
  meteo,
  constantes,
  risque,
}: Readonly<{ meteo: MeteoRecue | null; constantes: ConstantesDatees | null; risque: Risque | null }>) {
  const besoin = besoinEau(meteo?.releve.journee);
  return (
    <BoiteCockpit id="eau" titre="Eau et chaleur" source={`${sourceMeteo(meteo)} Règle de calcul : page Santé (indice de chaleur NOAA).`}>
      <dl className={GRILLE_CHIFFRES}>
        <Chiffre libelle="Besoin en eau estimé" valeur={nombreOuNull(besoin?.litres)} unite="L / 24 h" />
        <Chiffre
          libelle="Indice de chaleur du jour"
          valeur={nombreOuNull(besoin && Math.round(besoin.indice * 10) / 10)}
          unite="°C"
          note={besoin ? `Max ${nombre(besoin.temperatureMax)} °C, humidité min ${nombre(besoin.humiditeMin)} %` : undefined}
        />
        <Chiffre
          libelle="Eau bue"
          valeur={nombreOuNull(constantes?.eauLitres)}
          unite="L"
          note={constantes ? `Saisie du ${dateLisible(constantes.saisie)}` : "Aucune saisie récente"}
        />
      </dl>
      {risque && <p className="mt-3 font-semibold">{risque.titre}</p>}
      <Link href="/sante" className={`${classesBouton({ variante: "secondaire" })} mt-3 self-start`}>
        Saisir mes constantes
      </Link>
    </BoiteCockpit>
  );
}
