import Link from "next/link";
import { formaterDistance, formaterDuree } from "@/app/trajet/format";
import { classesBouton } from "@/components/ui/bouton";
import { Icone } from "@/components/ui/icones";
import { lienGpsTrajet, LIEN_PREPARER_TRAJET, type TrajetSuivant } from "@/lib/domain/cockpit-synthese";
import { dateLisible } from "@/lib/domain/sante";
import { BoiteCockpit, Chiffre, GRILLE_CHIFFRES } from "./boite-cockpit";

/** Le trajet enregistré le plus récent (la base ne connaît pas de date de départ prévue), avec l'accès direct au GPS. */
export function BoiteTrajet({ trajet }: Readonly<{ trajet: TrajetSuivant | null }>) {
  if (!trajet) {
    return (
      <BoiteCockpit id="trajet" titre="Prochain trajet" className="md:col-span-2">
        <p>Aucun trajet enregistré.</p>
        <Link href={LIEN_PREPARER_TRAJET} className={`${classesBouton({ variante: "primaire" })} mt-3 self-start`}>
          Préparer un trajet
        </Link>
      </BoiteCockpit>
    );
  }
  return (
    <BoiteCockpit id="trajet" titre="Prochain trajet" source={`Source : trajets enregistrés, dernier enregistré le ${dateLisible(trajet.creeLe)}.`} className="md:col-span-2">
      <p title={trajet.nom} className="mb-3 truncate text-lg font-semibold">
        {trajet.nom}
      </p>
      <dl className={GRILLE_CHIFFRES}>
        <Chiffre libelle="Distance" valeur={formaterDistance(trajet.distanceM)} />
        <Chiffre libelle="Durée estimée" valeur={formaterDuree(trajet.dureeH)} />
      </dl>
      <Link href={lienGpsTrajet(trajet.id)} className={`${classesBouton({ variante: "primaire", taille: "lg", pleineLargeur: true })} mt-4`}>
        <Icone nom="localiser" />
        Lancer le GPS
        <span className="sr-only"> : {trajet.nom}</span>
      </Link>
    </BoiteCockpit>
  );
}
