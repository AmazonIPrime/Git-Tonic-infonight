import { ListeEquipements } from "@/components/ListeEquipements";
import { SlotDataDetective } from "@/defis/data-detective";
import { SlotCasino } from "@/defis/ux";
import { equipementsDemo } from "@/lib/data/equipements";
import { evaluerPaquetage } from "@/lib/domain/paquetage";

const DUREE_SORTIE_HEURES = 8;

export default function PageSortie() {
  const verdict = evaluerPaquetage(equipementsDemo, { dureeHeures: DUREE_SORTIE_HEURES });
  const resume = `${verdict.obligatoiresPrets}/${verdict.obligatoiresTotal} équipements obligatoires prêts`;

  return (
    <div>
      <h1 className="text-2xl font-bold">Préparer une sortie de {DUREE_SORTIE_HEURES} h</h1>
      <p className="mt-2 text-lg" data-testid="resume-paquetage">
        {verdict.pret ? "Paquetage prêt." : "Paquetage incomplet."} {resume}
      </p>
      <SlotDataDetective resultatId="paquetage.obligatoires-prets" libelle={resume} />
      <ListeEquipements titre="Manquants" equipements={verdict.manquants} />
      <ListeEquipements titre="Hors service" equipements={verdict.horsService} />
      <ListeEquipements titre="À recharger" equipements={verdict.aCharger} />
      <SlotCasino contexte="sortie" />
    </div>
  );
}
