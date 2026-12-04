import { connection } from "next/server";
import { Alerte } from "@/components/ui/alerte";
import { BoiteAlertes } from "@/components/cockpit/boite-alertes";
import { BoiteEau } from "@/components/cockpit/boite-eau";
import { BoiteTrajet } from "@/components/cockpit/boite-trajet";
import { BoiteConditions, BoiteHeures, BoiteSoleil } from "@/components/cockpit/boites-meteo";
import { VerdictCockpit } from "@/components/cockpit/verdict";
import { lireContexteCockpit } from "@/lib/data/cockpit-contexte";
import { obtenirMeteo, type Meteo } from "@/lib/data/cockpit";
import { alertes, lirePosition } from "@/lib/domain/cockpit";
import { alertesActives, ecartAutreLieu, rendreVerdict, risqueDepuisConstantes } from "@/lib/domain/cockpit-synthese";
import { constantesValides, dateLisible } from "@/lib/domain/sante";
import { BoutonPosition } from "./bouton-position";
import { PositionManuelle } from "./position-manuelle";

/** Ce qui a été vérifié quand rien n'est à signaler. Hors direct, seules les heures encore à venir comptent : on n'annonce pas 12 h de calme. */
function texteSansAlerte(meteo: Meteo | null): string {
  let meteoTexte = "Alertes météo indisponibles.";
  if (meteo) {
    meteoTexte = meteo.enDirect ? "Aucune alerte météo sur 12 h." : `Aucune alerte sur les ${meteo.releve.previsions.length} h de prévision encore valables.`;
  }
  return `${meteoTexte} Aucune alerte de robot. Aucun protocole en retard.`;
}

function Avertissements({ meteo, km }: Readonly<{ meteo: Meteo | null; km: number | null }>) {
  return (
    <>
      {meteo && !meteo.enDirect && (
        <Alerte niveau="prudence">Source météo injoignable : dernière donnée reçue le {dateLisible(meteo.recu)}.</Alerte>
      )}
      {km !== null && (
        <Alerte niveau="prudence">Météo et alertes ci-dessous ne décrivent pas ta position : le relevé a été pris à {Math.round(km)} km.</Alerte>
      )}
    </>
  );
}

export async function ContenuCockpit({ searchParams }: Readonly<{ searchParams: PageProps<"/cockpit">["searchParams"] }>) {
  await connection();
  const { lat, lon } = await searchParams;
  const position = lirePosition(lat, lon);
  const meteo = position ? await obtenirMeteo(position) : null;
  const maintenant = new Date();
  const contexte = lireContexteCockpit(maintenant);
  // Un relevé pris ailleurs ne décrit pas ce lieu : les boîtes ne l'affichent pas, le verdict le dit.
  const km = position && meteo ? ecartAutreLieu(position, meteo) : null;
  const ici = meteo && km === null ? meteo : null;
  const constantes = constantesValides(contexte.constantes, maintenant);
  const risque = risqueDepuisConstantes(ici?.releve.journee, contexte.constantes, maintenant);
  const verdict = rendreVerdict({ position, meteo, maintenant, robots: contexte.robots, risque });
  const actives = alertesActives({
    meteo: ici,
    messagesMeteo: ici ? alertes(ici.releve) : [],
    robots: contexte.robots,
    protocoles: contexte.protocoles,
    maintenant,
  });

  return (
    <div className="flex flex-col gap-4">
      <VerdictCockpit verdict={verdict} />
      <BoutonPosition libelle={position ? "Actualiser ma position" : "Me localiser"} variante={position ? "secondaire" : "primaire"} />
      <Avertissements meteo={meteo} km={km} />
      <div className="grid gap-4 md:grid-cols-2">
        <BoiteAlertes alertes={actives} vide={texteSansAlerte(ici)} />
        <BoiteConditions meteo={ici} />
        <BoiteHeures meteo={ici} />
        <BoiteEau meteo={ici} constantes={constantes} risque={risque} />
        <BoiteSoleil meteo={ici} />
        <BoiteTrajet trajet={contexte.trajet} />
      </div>
      <PositionManuelle />
    </div>
  );
}
