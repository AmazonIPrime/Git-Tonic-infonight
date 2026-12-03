import { connection } from "next/server";
import { listerEquipements } from "@/lib/data/sortie";
import { lireSortie } from "@/lib/domain/sortie";
import { CarteAnomalie } from "./anomalie";
import { listerDecisions } from "./decisions";
import { detecterDoublons } from "./doublons";
import { Historique } from "./historique";
import { Sources } from "./sources";

type Parametres = Promise<Record<string, string | string[] | undefined>>;

/** Défi Data Detective : contrôle des doublons derrière le verdict de la page sortie. */
export async function ControlePaquetage({ searchParams }: Readonly<{ searchParams: Parametres }>) {
  await connection();
  const { heures, difficulte, controle } = await searchParams;
  const sortie = lireSortie(heures, difficulte);
  const refus = controle === "refuse";
  const equipements = listerEquipements();
  const anomalies = detecterDoublons(equipements);
  const decisions = listerDecisions();
  return (
    <section aria-labelledby="titre-controle" className="flex flex-col gap-3">
      <h2 id="titre-controle" className="text-xl font-bold">Contrôle des données : doublons</h2>
      {refus && (
        <p role="alert">Décision non enregistrée : le motif est obligatoire, et le paquetage a pu changer entre-temps.</p>
      )}
      <Sources equipements={equipements} sortie={sortie} />
      {anomalies.length === 0 && (
        <p>
          {equipements.length === 0
            ? "Aucun équipement saisi : rien à contrôler."
            : `Aucun doublon probable parmi les lignes saisies (${equipements.length}).`}
        </p>
      )}
      {anomalies.map((a) => {
        const derniere = decisions.find((d) => d.details.signature === a.signature);
        return (
          <CarteAnomalie
            key={a.signature}
            anomalie={a}
            equipements={equipements}
            sortie={sortie}
            attente={derniere?.choix === "a_verifier" ? derniere : undefined}
            refus={refus}
          />
        );
      })}
      <Historique decisions={decisions} />
    </section>
  );
}
